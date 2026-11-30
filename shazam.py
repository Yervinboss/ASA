import sys, json, asyncio
from shazamio import Shazam


async def main(percorso):
    shazam = Shazam()
    try:
        try:
            out = await shazam.recognize(percorso)
        except AttributeError:
            out = await shazam.recognize_song(percorso)
        if hasattr(out, 'model_dump'):
            out = out.model_dump()
        track = out.get('track') if isinstance(out, dict) else None
        if not track:
            print(json.dumps({'ok': False}))
            return
        meta = {}
        for sec in track.get('sections', []) or []:
            for voce in sec.get('metadata', []) or []:
                meta[voce.get('title')] = voce.get('text')
        img = track.get('images') or {}
        print(json.dumps({
            'ok': True,
            'titolo': track.get('title'),
            'artista': track.get('subtitle'),
            'copertina': img.get('coverarthq') or img.get('coverart'),
            'album': meta.get('Album'),
            'anno': meta.get('Released'),
            'genere': (track.get('genres') or {}).get('primary'),
        }))
    except Exception as e:
        print(json.dumps({'ok': False, 'errore': str(e)}))


asyncio.run(main(sys.argv[1]))
