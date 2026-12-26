"""Plan Maker on this PC: shows the app and makes realistic photos with Blender. Start: py server.py [port]
Only this computer can reach it."""
import http.server, json, os, queue, re, subprocess, sys, threading, time, uuid
from pathlib import Path
from urllib.parse import unquote, urlsplit

HOME = Path(__file__).resolve().parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8170
OUT, WORK = HOME / 'render' / 'out', HOME / 'render' / 'cache' / 'jobs'
HOSTS = {f'127.0.0.1:{PORT}', f'localhost:{PORT}'}
LIMIT = 80_000_000
jobs, line = {}, queue.Queue()


def blender():
    if os.environ.get('BLENDER'):
        return os.environ['BLENDER']
    found = sorted(Path(os.environ.get('ProgramFiles', 'C:/Program Files'), 'Blender Foundation').glob('Blender */blender.exe'), key=lambda p: [int(n) for n in re.findall(r'\d+', p.parent.name)])
    return str(found[-1]) if found else None


def work():
    """One photo at a time, so the graphics card is never asked for two."""
    while True:
        key = line.get(); job = jobs[key]; start = time.time(); src = WORK / f'{key}.json'; tail = []
        try:
            exe = blender()
            if not exe:
                raise RuntimeError('Blender was not found on this PC.')
            if not (HOME / 'render' / 'assets').is_dir():
                raise RuntimeError('The files for photos are missing. Run this once: py render/fetch.py')
            job.update(state='working', percent=3, text='Blender is starting…')
            flags = subprocess.CREATE_NO_WINDOW | subprocess.BELOW_NORMAL_PRIORITY_CLASS if os.name == 'nt' else 0
            p = subprocess.Popen([exe, '-b', '--factory-startup', '-Y', '-P', str(HOME / 'render' / 'house.py'), '--', str(src), str(OUT / f'{key}.jpg')], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace', creationflags=flags)
            watch = threading.Timer(900 + 400 * len(job.get('tour') or []), p.kill); watch.start()
            for row in p.stdout:
                row = row.rstrip(); tail = (tail + [row])[-60:]
                if m := re.match(r'STEP (\d+) (.+)', row):
                    job.update(percent=int(m[1]), text=m[2])
                elif (m := re.search(r'Sample (\d+)/(\d+)', row)) and job['percent'] >= 40 and not job.get('tour'):
                    job.update(percent=40 + int(58 * int(m[1]) / int(m[2])), text='Following the light…')
            p.wait(); watch.cancel()
            stops = [i for i in range(len(job.get('tour') or [])) if (OUT / f'{key}-{i}.jpg').exists()]
            if not (OUT / f'{key}.jpg').exists() and (not stops or len(stops) < len(job['tour'])):
                raise RuntimeError('Blender could not finish the photo. The report is in render/cache/jobs.')
            secs = round(time.time() - start); note = {'name': job['name'], 'made': time.strftime('%Y-%m-%d %H:%M'), 'seconds': secs, **({'tour': job['tour'], 'rooms': job['rooms']} if stops else {})}
            (OUT / f'{key}.json').write_text(json.dumps(note), 'utf-8')
            job.update(state='done', percent=100, seconds=secs, key=key, name=job['name'], url=f"render/out/{key}{'-0' if stops else ''}.jpg")
            src.unlink(missing_ok=True)
        except Exception as e:
            job.update(state='failed', error=str(e))
        finally:
            (WORK / f'{key}.log').write_text('\n'.join(tail), 'utf-8')


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version, timeout = 'HTTP/1.1', 30
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript'}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(HOME), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); self.send_header('X-Content-Type-Options', 'nosniff'); super().end_headers()

    def say(self, code, data):
        body = json.dumps(data).encode(); self.send_response(code); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)

    def ours(self):
        """Another website open in the same browser must not be able to use this."""
        return self.headers.get('Host') in HOSTS and self.headers.get('Origin', f'http://{self.headers.get("Host")}') in {f'http://{h}' for h in HOSTS}

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if not self.ours():
            return self.say(403, {'error': 'Only the app on this PC can use this.'})
        if path == '/api/photos':
            rows = [{**json.loads(f.read_text('utf-8')), 'url': f'render/out/{f.stem}{end}.jpg', 'key': f.stem} for f in OUT.glob('*.json') for end in ('', '-0') if (OUT / f'{f.stem}{end}.jpg').exists()]
            return self.say(200, sorted(rows, key=lambda r: r['made'], reverse=True))
        if m := re.fullmatch(r'/api/photo/([0-9a-f]{12})', path):
            job = jobs.get(m[1]); return self.say(200, job) if job else self.say(404, {'error': 'That photo is not known.'})
        if any(p.startswith('.') for p in path.split('/')) or re.match(r'/render/(?!out/[0-9a-f]{12}(?:-\d{1,2})?\.jpg$)', path) or path.endswith('.py'):
            return self.say(404, {'error': 'Not found.'})
        super().do_GET()

    do_HEAD = do_GET

    def do_POST(self):
        size = int(self.headers.get('Content-Length') or 0)
        if not self.ours() or self.headers.get('X-Plan-Maker') != '1':
            return self.say(403, {'error': 'Only the app on this PC can use this.'})
        if urlsplit(self.path).path != '/api/photo':
            return self.say(404, {'error': 'Not found.'})
        if not 0 < size <= LIMIT:
            self.close_connection = True; return self.say(413, {'error': 'The house is too big to send.'})
        try:
            data = json.loads(self.rfile.read(size)); assert isinstance(data['meshes'], list) and all(isinstance(data['cam'][k], (int, float)) for k in ('x', 'y', 'h', 'yaw', 'pitch', 'fov'))
            stops = [{'name': str(t.get('name') or 'Room')[:40], 'out': bool(t.get('out')), 'floor': int(t['floor']), **{k: float(t[k]) for k in ('x', 'y', 'h', 'yaw')}} for t in data.get('tour') or []]; assert len(stops) <= 24
            rooms = [{'name': str(t.get('name') or '')[:40], 'floor': int(t['floor']), **{k: float(t[k]) for k in 'xywh'}} for t in data['rooms']] if stops else []; data['tour'] = stops
        except (ValueError, KeyError, TypeError, AttributeError, AssertionError):
            return self.say(400, {'error': 'The house could not be read.'})
        if line.qsize() > 5:
            return self.say(429, {'error': 'Six photos are already waiting. Try again in a moment.'})
        key = uuid.uuid4().hex[:12]; (WORK / f'{key}.json').write_text(json.dumps(data), 'utf-8')
        jobs[key] = {'state': 'waiting', 'percent': 1, 'text': 'Waiting for the photo before this one…', 'name': str(data.get('name') or 'Photo')[:80], 'tour': stops, 'rooms': rooms}
        line.put(key); self.say(200, {'id': key})


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True); WORK.mkdir(parents=True, exist_ok=True)
    threading.Thread(target=work, daemon=True).start()
    print(f'Plan Maker: http://127.0.0.1:{PORT}', flush=True)
    class Server(http.server.ThreadingHTTPServer):
        request_queue_size = 128  # a page asks for many files at once
        daemon_threads = True
    Server(('127.0.0.1', PORT), Handler).serve_forever()
