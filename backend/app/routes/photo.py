"""Optional online help for the Photo Privacy Scanner. Every call is started by the visitor; nothing is stored."""
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from ..config import settings
from ..services import photo_place
from ..services.plans import one_check
from ..utils.privacy import clean_text
from .scan import read_upload, t

router = APIRouter(prefix="/api/photo", tags=["photo"])
MAX_PICTURE = 3 * 1024 * 1024


class Position(BaseModel):
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lon: float = Field(ge=-180, le=180, allow_inf_nan=False)
    language: Literal["en", "ne"] = "en"


def refuse(problem: photo_place.ServiceProblem, lang: str) -> HTTPException:
    status, message = {
        "off": (503, t(lang, "The online search is not switched on.", "अनलाइन खोज खोलिएको छैन।")),
        "key": (503, t(lang, "Google did not accept this website's key.", "Google ले यो वेबसाइटको key स्वीकार गरेन।")),
        "busy": (429, t(lang, "The free limit is used up for now. Try again later.", "अहिलेको निःशुल्क सीमा सकियो। पछि फेरि प्रयास गर्नुहोस्।")),
        "full": (503, t(lang, "Google's AI is overloaded right now. Try again in a minute.", "Google को AI अहिले धेरै व्यस्त छ। एक मिनेटपछि फेरि प्रयास गर्नुहोस्।")),
    }.get(problem.why, (502, t(lang, "The online service did not answer. Try again.", "अनलाइन सेवाले जवाफ दिएन। फेरि प्रयास गर्नुहोस्।")))
    return HTTPException(status, message)


@router.get("/status")
def status():
    return {"search": bool(settings.gemini_api_key)}


@router.post("/address")
async def address(req: Position):
    """In the body, not the web address, so coordinates do not end up in access logs."""
    try:
        return {"address": await photo_place.address(req.lat, req.lon, req.language)}
    except photo_place.ServiceProblem as problem:
        raise refuse(problem, req.language) from None


async def shrunk(file: UploadFile, agreed: bool, language: str) -> bytes:
    data = await read_upload(file, MAX_PICTURE)
    if not agreed:
        raise HTTPException(422, t(language, "Agree to send the picture to Google first.", "पहिले तस्बिर Google लाई पठाउन सहमति दिनुहोस्।"))
    return await run_in_threadpool(photo_place.shrink, data)


@router.post("/profile", dependencies=[Depends(one_check)])
async def profile(file: UploadFile = File(...), agreed: bool = Form(False), language: Literal["en", "ne"] = Form("en")):
    """What an advertising company could work out from the picture, and which kinds of adverts that suggests."""
    picture = await shrunk(file, agreed, language)
    try:
        return await photo_place.ask_profile(picture, language)
    except photo_place.ServiceProblem as problem:
        raise refuse(problem, language) from None


@router.post("/risks", dependencies=[Depends(one_check)])
async def risks(file: UploadFile = File(...), agreed: bool = Form(False), language: Literal["en", "ne"] = Form("en")):
    """What in the picture is worth hiding before it is shared."""
    picture = await shrunk(file, agreed, language)
    try:
        return await photo_place.ask_risks(picture, language)
    except photo_place.ServiceProblem as problem:
        raise refuse(problem, language) from None


@router.post("/opinion", dependencies=[Depends(one_check)])
async def opinion(file: UploadFile | None = File(None), text: str = Form("", max_length=5000), agreed: bool = Form(False),
                  language: Literal["en", "ne"] = Form("en")):
    """Google AI's reading of a message or a screenshot of one."""
    words = clean_text(text).strip()
    if file is None and len(words) < 3:
        raise HTTPException(422, t(language, "Add a screenshot or type the message.", "स्क्रिनसट राख्नुहोस् वा सन्देश लेख्नुहोस्।"))
    if not agreed:
        raise HTTPException(422, t(language, "Agree to send the message to Google first.", "पहिले सन्देश Google लाई पठाउन सहमति दिनुहोस्।"))
    picture = await shrunk(file, agreed, language) if file is not None else None
    try:
        return await photo_place.ask_opinion(words, picture, language)
    except photo_place.ServiceProblem as problem:
        raise refuse(problem, language) from None


@router.post("/locate", dependencies=[Depends(one_check)])
async def locate(file: UploadFile = File(...), agreed: bool = Form(False), language: Literal["en", "ne"] = Form("en")):
    picture = await shrunk(file, agreed, language)
    try:
        guess = await photo_place.ask_ai(picture, language)
    except photo_place.ServiceProblem as problem:
        raise refuse(problem, language) from None
    try:
        found = await photo_place.position(guess)
    except photo_place.ServiceProblem:
        found = None  # the answer is still useful without a map position
    return {**guess.model_dump(), "map": found}
