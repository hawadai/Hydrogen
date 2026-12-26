"""Matching against the saved phishing list, with a tiny stand-in list and no network."""
import pytest

from app.detectors.url import analyse_url
from app.services import phishing_list


@pytest.fixture
def save_list(monkeypatch, tmp_path):
    monkeypatch.setattr(phishing_list, "PATH", tmp_path / "list.txt.gz")
    monkeypatch.setattr(phishing_list, "RUNTIME", None)
    phishing_list.snapshot.cache_clear()
    yield lambda: phishing_list.save(
        ["bad.example", "esewa.com.np"], ["http://host.example/a/login.php?id=1"], "2026-12-26")
    phishing_list.snapshot.cache_clear()


def check(value):
    found, details = analyse_url(value)
    return "listed_phishing" in [i.code for i in found], details["phishing_lists"][0]["state"]  # Phishing.Database


def test_listed_domain_and_exact_link(save_list):
    save_list()
    assert check("https://bad.example/anything") == (True, "listed")
    assert check("www.bad.example") == (True, "listed")
    assert check("https://host.example/a/login.php?id=1") == (True, "listed")


def test_other_addresses_are_not_listed(save_list):
    save_list()
    assert check("https://host.example/a/other") == (False, "not_listed")
    assert check("https://notbad.example") == (False, "not_listed")
    assert check("https://esewa.com.np/login") == (False, "not_listed")  # official domain


def test_without_a_saved_list_the_status_is_unavailable(save_list):
    assert check("https://bad.example") == (False, "unavailable")
