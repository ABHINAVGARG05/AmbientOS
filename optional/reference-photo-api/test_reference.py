import os
import secrets
import unittest
from pathlib import Path

os.environ.update(PUBLIC_ORIGIN="https://example.org", PHOTO_DIR=str(Path(__file__).resolve().parents[2]/"media"), PHOTO_API_KEY=secrets.token_hex(32))
from fastapi.testclient import TestClient
from app import app, KEY


class Reference(unittest.TestCase):
    def test_list_and_download(self):
        client = TestClient(app)
        self.assertEqual(client.get("/photos").status_code, 401)
        client.headers["Authorization"] = "Bearer " + KEY
        photo = client.get("/photos").json()["photos"][0]
        self.assertEqual(client.get(photo["url"]).headers["content-type"], "image/jpeg")

