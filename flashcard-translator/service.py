import json
from http.server import BaseHTTPRequestHandler, HTTPServer

import torch
from transformers import MarianMTModel, MarianTokenizer

MODEL_NAME = "Helsinki-NLP/opus-mt-ROMANCE-en"
torch.set_num_threads(2)
tokenizer = MarianTokenizer.from_pretrained(MODEL_NAME)
model = MarianMTModel.from_pretrained(MODEL_NAME).eval()


def translate(segments):
    translations = []
    for offset in range(0, len(segments), 8):
        batch = tokenizer(segments[offset:offset + 8], padding=True, return_tensors="pt")
        if batch.input_ids.shape[1] > 512:
            raise ValueError("Expected segments with at most 512 tokens")
        with torch.inference_mode():
            max_output = min(512, max(24, batch.input_ids.shape[1] * 3))
            result = model.generate(**batch, max_new_tokens=max_output, num_beams=1)
        translations.extend(tokenizer.batch_decode(result, skip_special_tokens=True))
    return translations


class TranslationEndpoint(BaseHTTPRequestHandler):
    def respond(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", 0))
            if self.path != "/translate" or not 0 < size <= 65536:
                raise ValueError("Expected POST /translate with at most 65536 bytes")
            if self.headers.get_content_type() != "application/json":
                self.respond(415, {"error": "Expected application/json"})
                return
            segments = json.loads(self.rfile.read(size))["segments"]
            if not isinstance(segments, list) or not 0 < len(segments) <= 128:
                raise ValueError("Expected 1–128 text segments")
            if not all(isinstance(segment, str) for segment in segments):
                raise ValueError("Expected text segments")
            self.respond(200, {"segments": translate(segments)})
        except (ValueError, KeyError, TypeError):
            self.respond(400, {"error": "Invalid translation request"})


HTTPServer(("0.0.0.0", 8080), TranslationEndpoint).serve_forever()
