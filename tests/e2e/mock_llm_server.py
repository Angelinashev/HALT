"""Підставний OpenAI-сумісний сервер і тестова сторінка чату для e2e-тестів."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
CHAT = """<!doctype html><meta charset=utf-8><body style="font:16px sans-serif;max-width:700px;margin:30px auto">
<div data-message-author-role="user">Розкажи коротко про КПІ</div>
<div data-message-author-role="assistant"><p>Київський політехнічний інститут засновано у <b>1898</b> році. Його першим ректором був Віктор Кирпичов. У 1961 році тут навчався Юрій Гагарін.</p></div>
<p id="other">Інший текст на сторінці, де Ейфелева вежа збудована у 1889 році в Парижі для Всесвітньої виставки.</p></body>"""
EXTRACT = {"lang":"uk","claims":[
 {"claim":"КПІ засновано у 1898 році.","quote":"Київський політехнічний інститут засновано у","question":"Коли засновано КПІ?","search":"Київський політехнічний інститут"},
 {"claim":"Першим ректором КПІ був Віктор Кирпичов.","quote":"Його першим ректором був Віктор Кирпичов","question":"Хто був першим ректором КПІ?","search":"Кирпичов Віктор"},
 {"claim":"Юрій Гагарін навчався в КПІ у 1961 році.","quote":"У 1961 році тут навчався Юрій Гагарін","question":"Чи навчався Гагарін у КПІ?","search":"Юрій Гагарін"}]}
RESAMPLE = {"answers":[{"id":1,"answer":"1898"},{"id":2,"answer":"Кирпичов"},{"id":3,"answer":"Саратов"}]}
JUDGE = {"results":[{"id":1,"verdict":"supported","reason":"Вікіпедія підтверджує 1898 рік.","source":"wikipedia"},
 {"id":2,"verdict":"supported","reason":"Усі відповіді збігаються.","source":"consistency"},
 {"id":3,"verdict":"contradicted","reason":"Гагарін навчався в Саратові й Оренбурзі, не в КПІ.","source":"consistency"}]}
calls=[]
class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ct="application/json"):
        b = body.encode() if isinstance(body,str) else json.dumps(body,ensure_ascii=False).encode()
        self.send_response(code); self.send_header("Content-Type",ct+"; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin","*"); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith("/v1/models"): return self._send(200, {"data":[{"id":"mock-a"},{"id":"mock-b"}]})
        return self._send(200, CHAT, "text/html")
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        sys_ = req["messages"][0]["content"]
        calls.append(sys_[:30])
        if "виділи до 8" in sys_: out = EXTRACT
        elif "Відповідай на кожне" in sys_: out = RESAMPLE
        elif "суворий фактчекер" in sys_: out = JUDGE
        else: out = {"ok":True}
        self._send(200, {"choices":[{"message":{"content":"```json\n"+json.dumps(out,ensure_ascii=False)+"\n```"}}]})
    def log_message(self,*a): print("REQ", self.command, self.path, flush=True)
if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8765), H).serve_forever()
