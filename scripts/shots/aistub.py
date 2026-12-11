#!/usr/bin/env python3
"""Stand-ins for the AI providers and the model servers on this computer, for the checks and the pictures.

    aistub.py <dir>    serves on 127.0.0.1 at a free port, which it writes to <dir>/stub.port

SI reaches them in a test run through SI_AI_STUB (app/ais.js): https://openrouter.ai/api/v1/key becomes
<stub>/openrouter.ai/api/v1/key, and Ollama's http://127.0.0.1:11434/api/tags becomes <stub>/127.0.0.1-11434/api/tags.

    a provider     answers 200 when the request carries one of the made-up keys sk-test-si-0000 or sk-test-si-4f2a
                   (as a Bearer token, or in x-goog-api-key), 401 otherwise
    Ollama         at 127.0.0.1-11434, with three made-up models; its version is in <dir>/ollama-version (0.14.2
                   without it), and with <dir>/ollama-off it isn't running
    LM Studio      at 127.0.0.1-1234 only with <dir>/lmstudio-on
    another server at 127.0.0.1-8000, OpenAI-compatible, with one model

Each request is a line in <dir>/stub.jsonl: the path, and whether it carried the good key. Never a key itself.
Standard library only.
"""
import json, os, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

GOOD = {'sk-test-si-0000', 'sk-test-si-4f2a'}
D = sys.argv[1] if len(sys.argv) > 1 else '.'
MODELS = ['gpt-oss:20b', 'qwen3-coder:30b', 'devstral-small:24b']


def has(name):
    return os.path.exists(os.path.join(D, name))


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, code, body, kind='application/json'):
        b = body.encode() if isinstance(body, str) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        auth = self.headers.get('Authorization', '')
        good = auth.removeprefix('Bearer ') in GOOD and auth.startswith('Bearer ') or self.headers.get('x-goog-api-key') in GOOD
        sent = bool(auth or self.headers.get('x-goog-api-key'))
        with open(os.path.join(D, 'stub.jsonl'), 'a') as f:
            f.write(json.dumps({'path': self.path, 'key': sent, 'good': good}) + '\n')
        host, _, rest = self.path.lstrip('/').partition('/')
        rest = '/' + rest
        if host == '127.0.0.1-11434':
            if has('ollama-off'):
                return self.reply(502, {'error': 'nothing here'})
            v = open(os.path.join(D, 'ollama-version')).read().strip() if has('ollama-version') else '0.14.2'
            if rest == '/':
                return self.reply(200, 'Ollama is running', 'text/plain; charset=utf-8')
            if rest == '/api/version':
                return self.reply(200, {'version': v})
            if rest == '/api/tags':
                return self.reply(200, {'models': [{'name': m, 'model': m, 'size': 1, 'details': {'family': 'made-up'}} for m in MODELS]})
            return self.reply(404, '404 page not found', 'text/plain')
        if host == '127.0.0.1-1234':
            if not has('lmstudio-on'):
                return self.reply(502, {'error': 'nothing here'})
            if rest == '/api/v1/models':
                return self.reply(200, {'models': [{'type': 'llm', 'key': 'openai/gpt-oss-20b', 'display_name': 'gpt-oss 20B'},
                                                   {'type': 'embedding', 'key': 'text-embedding-made-up', 'display_name': 'Embedding'}]})
            return self.reply(404, {'error': 'unknown'})
        if host == '127.0.0.1-8000':
            if rest == '/v1/models':
                return self.reply(200, {'object': 'list', 'data': [{'id': 'local-coder', 'object': 'model'}]})
            return self.reply(404, {'error': 'unknown'})
        if '.' in host:
            # a provider: any of its checks answers to the good key
            return self.reply(200, {'data': [], 'models': []}) if good else self.reply(401, {'error': {'message': 'invalid key'}})
        return self.reply(404, {'error': 'unknown'})


if __name__ == '__main__':
    s = ThreadingHTTPServer(('127.0.0.1', 0), H)
    tmp = os.path.join(D, 'stub.port.tmp')
    open(tmp, 'w').write(str(s.server_address[1]))
    os.replace(tmp, os.path.join(D, 'stub.port'))
    s.serve_forever()
