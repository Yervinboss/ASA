F='%(id)s | %(duration)s | %(title)s'
cd ~/asa-bot
echo "--- 1: ordinati per data"
yt-dlp --flat-playlist --print "$F" "ytsearchdate5:Enny P Fetish Al Mare" 2>&1 | head -n 6
echo "--- 2: piu risultati, con official video"
yt-dlp --flat-playlist --print "$F" "ytsearch10:Enny P Fetish Al Mare official video" 2>&1 | head -n 12
echo "--- 3: YouTube Music"
yt-dlp --flat-playlist --playlist-end 5 --print "$F" "https://music.youtube.com/search?q=Enny+P+Fetish+Al+Mare" 2>&1 | head -n 6
echo "--- 4: la libreria del bot"
NODE_OPTIONS=--max-http-header-size=65536 node -e "require('yt-search')('Enny P Fetish Al Mare').then(r => console.log((r.videos || []).slice(0, 5).map(v => v.videoId + ' | ' + v.seconds + ' | ' + v.title).join('\n') || 'vuoto')).catch(e => console.log('errore:', e.message))"
echo "--- fine"
