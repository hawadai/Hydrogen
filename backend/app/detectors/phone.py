"""Phone number validation and E.164 normalisation."""
import phonenumbers

DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


class InvalidPhone(ValueError):
    pass


def normalise(number: str, country_code: str = "+977") -> str:
    raw = number.translate(DEVANAGARI_DIGITS).strip()
    if any(c.isalpha() for c in raw):
        raise InvalidPhone("Enter digits only.")
    if not raw.startswith("+"):
        region = phonenumbers.region_code_for_country_code(int(country_code.lstrip("+")))
        if region == "ZZ":
            raise InvalidPhone("Unknown country code.")
    else:
        region = None
    try:
        parsed = phonenumbers.parse(raw, region)
    except phonenumbers.NumberParseException as exc:
        raise InvalidPhone("Enter a valid phone number.") from exc
    if not phonenumbers.is_possible_number(parsed):
        raise InvalidPhone("That number is too short or too long.")
    if not phonenumbers.is_valid_number(parsed):
        raise InvalidPhone("That is not a valid number for this country.")
    return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)
