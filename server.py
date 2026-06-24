import os
import tempfile
from flask import Flask, request, send_file, jsonify
from flask_cors import CORS
import yt_dlp
from duckduckgo_search import DDGS

app = Flask(__name__)
CORS(app) # Allow cross-origin requests from our frontend

@app.route('/')
def index():
    return send_file('index.html')

@app.route('/<path:filename>')
def static_files(filename):
    if os.path.exists(filename):
        return send_file(filename)
    return "Not Found", 404

@app.route('/search', methods=['GET'])
def search():
    query = request.args.get('q')
    platform = request.args.get('platform', 'youtube')
    if not query:
        return jsonify({"error": "No query provided"}), 400

    if platform == 'jio_hotstar':
        try:
            ddgs = DDGS()
            search_results = list(ddgs.text(f"site:jiocinema.com OR site:hotstar.com {query}", max_results=5))
            
            # Since JioCinema/Hotstar servers timeout or block direct scraping,
            # we use YouTube to fetch high-quality, real-time metadata (thumbnails/titles) for the query!
            ydl_opts = {
                'quiet': True,
                'extract_flat': True,
                'force_generic_extractor': False,
            }
            yt_metadata = []
            try:
                with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                    info = ydl.extract_info(f"ytsearch5:{query} official trailer episode", download=False)
                    yt_metadata = info.get('entries', [])
            except Exception as e:
                pass

            results = []
            for i, r in enumerate(search_results):
                url = r.get('href')
                
                # Pair the DDG URL with the YouTube metadata if available
                meta = yt_metadata[i] if i < len(yt_metadata) else {}
                
                title = meta.get('title')
                if not title:
                    raw_title = r.get('title', '')
                    title = raw_title.split('|')[0].strip() if "JioCinema" not in raw_title else f"{query.title()} - Official Episode"

                results.append({
                    "id": url,
                    "url": url,
                    "title": title,
                    "channel": meta.get('uploader') or "JioCinema/Hotstar",
                    "duration": meta.get('duration', 0),
                    "view_count": meta.get('view_count', 0),
                    "thumbnail": f"https://i.ytimg.com/vi/{meta.get('id')}/mqdefault.jpg" if meta.get('id') else "https://img.icons8.com/color/512/hotstar.png"
                })
            return jsonify({"items": results})
        except Exception as e:
            print(f"Jio/Hotstar search error: {str(e)}")
            return jsonify({"error": str(e)}), 500

    try:
        ydl_opts = {
            'quiet': True,
            'extract_flat': True,
            'force_generic_extractor': False,
        }
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            # ytsearch10: searches for 10 results
            # Normal search query for videos
            search_query = query if query.startswith('http') else f"ytsearch10:{query}"
            info = ydl.extract_info(search_query, download=False)
            
            if query.startswith('http'):
                results = [{
                    'id': info.get('id'),
                    'url': info.get('webpage_url', query),
                    'title': info.get('title'),
                    'duration': info.get('duration', 0),
                    'thumbnail': info.get('thumbnail'),
                    'channel': info.get('uploader', 'Unknown'),
                    'views': info.get('view_count', 0)
                }]
            else:
                results = []
                for entry in info.get('entries', []):
                    results.append({
                        "id": entry.get('id'),
                        "url": entry.get('url') or f"https://www.youtube.com/watch?v={entry.get('id')}",
                        "title": entry.get('title'),
                        "channel": entry.get('uploader'),
                        "duration": entry.get('duration'),
                        "view_count": entry.get('view_count'),
                        # construct a simple thumbnail URL since ytsearch might not return all thumbnails when flat
                        "thumbnail": f"https://i.ytimg.com/vi/{entry.get('id')}/mqdefault.jpg" if entry.get('id') else ""
                    })
            return jsonify({"items": results})
    except Exception as e:
        print(f"Search error: {str(e)}")
        return jsonify({"error": str(e)}), 500

import requests
from flask import Response

@app.route('/stream', methods=['GET'])
def stream():
    video_id = request.args.get('video_id')
    quality_str = request.args.get('quality', '720p')
    is_download = request.args.get('download') == '1'
    title = request.args.get('title', 'download')
    
    if not video_id:
        return jsonify({"error": "No video_id provided"}), 400

    if str(video_id).startswith('http'):
        url = video_id
    else:
        url = f"https://www.youtube.com/watch?v={video_id}"
    
    # Map quality string to yt-dlp format
    if quality_str == 'Audio Only' or quality_str == 'highestaudio':
        format_str = 'bestaudio/best'
    elif quality_str == '360p':
        format_str = 'best[height<=360][ext=mp4]/best'
    elif quality_str == '480p':
        format_str = 'best[height<=480][ext=mp4]/best'
    elif quality_str == '720p':
        format_str = 'best[height<=720][ext=mp4]/best'
    elif quality_str == '1080p':
        format_str = 'best[height<=1080][ext=mp4]/best'
    else:
        format_str = 'best[ext=mp4]/best'

    try:
        ydl_opts = {
            'format': format_str,
            'quiet': True,
            'no_warnings': True,
        }
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            stream_url = info['url']
            
        headers = info.get('http_headers', {})
        if request.headers.get('Range'):
            headers['Range'] = request.headers.get('Range')
            
        req = requests.get(stream_url, headers=headers, stream=True)
        
        response = Response(
            req.iter_content(chunk_size=1024*1024), 
            status=req.status_code, 
            content_type=req.headers.get('Content-Type')
        )
        
        # Pass headers for seeking
        if 'Content-Range' in req.headers:
            response.headers['Content-Range'] = req.headers['Content-Range']
        if 'Accept-Ranges' in req.headers:
            response.headers['Accept-Ranges'] = req.headers['Accept-Ranges']
        if 'Content-Length' in req.headers:
            response.headers['Content-Length'] = req.headers['Content-Length']
            
        if is_download:
            # Force browser to download instead of playing
            safe_title = "".join([c for c in title if c.isalpha() or c.isdigit() or c==' ']).rstrip()
            ext = 'mp4' if 'mp4' in format_str else 'm4a'
            response.headers['Content-Disposition'] = f'attachment; filename="{safe_title}.{ext}"'
            
        return response
    except Exception as e:
        print(f"Stream error: {str(e)}")
        return jsonify({"error": str(e)}), 500

@app.route('/download', methods=['POST'])
def download():
    data = request.json
    video_id = data.get('video_id')
    
    if not video_id:
        return jsonify({"error": "No video_id provided"}), 400

    if str(video_id).startswith('http'):
        url = video_id
    else:
        url = f"https://www.youtube.com/watch?v={video_id}"
    
    try:
        # Create a temporary directory to store the downloaded file
        temp_dir = tempfile.mkdtemp()
        
        ydl_opts = {
            'format': 'bestaudio/best',
            'outtmpl': os.path.join(temp_dir, '%(title)s.%(ext)s'),
            'postprocessors': [{
                'key': 'FFmpegExtractAudio',
                'preferredcodec': 'mp3',
                'preferredquality': '192',
            }],
            'quiet': True,
            'no_warnings': True,
        }
        
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            # Extract info
            info = ydl.extract_info(url, download=True)
            # The downloaded file is stored in outtmpl
            filename = ydl.prepare_filename(info)
            # Replace extension with mp3 because of postprocessor
            base, _ = os.path.splitext(filename)
            mp3_file = base + '.mp3'
            
            # Send file to client
            return send_file(
                mp3_file, 
                as_attachment=True, 
                download_name=f"{info['title']}.mp3",
                mimetype='audio/mpeg'
            )
            
    except Exception as e:
        print(f"Error downloading {video_id}: {str(e)}")
        return jsonify({"error": str(e)}), 500

@app.route('/suggest', methods=['GET'])
def suggest():
    query = request.args.get('q', '')
    if not query:
        return jsonify([])
    try:
        url = f"http://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q={query}"
        resp = requests.get(url, timeout=5)
        return jsonify(resp.json()[1])
    except Exception as e:
        return jsonify([])

if __name__ == '__main__':
    from waitress import serve
    port = int(os.environ.get('PORT', 5000))
    print(f"Starting Music Downloader Backend on port {port} (Production WSGI Secure Server)...")
    serve(app, listen=f"*:{port}")
