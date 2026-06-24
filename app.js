// Initialize Lucide icons
lucide.createIcons();

class MusicApp {
    constructor() {
        this.quality = localStorage.getItem('dl_quality') || 'highestaudio';
        this.activeDownloads = {};
        this.isLoadingRecommendations = false;
        this.recommendationQueries = [
            'latest trending indian songs', 'top pop songs', 'viral hits', 
            'best romantic songs', 'lo-fi chill beats', 'electronic dance music', 
            'bollywood party songs', 'top acoustic covers', 'indie folk songs',
            'hip hop hits', 'r&b classics', 'latin pop hits'
        ];
        this.usedQueries = new Set();
        
        this.initElements();
        // Autocomplete setup
        let debounceTimer;
        this.searchInput.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                this.fetchSuggestions(e.target.value);
            }, 300);
        });

        // Close suggestions when clicking outside
        document.addEventListener('click', (e) => {
            if (!this.searchInput.contains(e.target) && e.target.id !== 'search-suggestions') {
                this.hideSuggestions();
            }
        });

        this.initEventListeners();
        this.loadSettings();
        this.initDatabase();
        this.loadRecommendations();
        
        // Hide splash screen after initialization
        setTimeout(() => {
            const splash = document.getElementById('splash-screen');
            if (splash) {
                splash.style.opacity = '0';
                splash.style.visibility = 'hidden';
                setTimeout(() => splash.remove(), 600); // Remove from DOM after fade out
            }
        }, 2000); // Show for 2 seconds for full view
    }

    initElements() {
        this.navItems = document.querySelectorAll('.nav-item');
        this.pages = document.querySelectorAll('.page');
        
        this.searchInput = document.getElementById('search-input');
        this.searchBtn = document.getElementById('search-btn');
        this.searchResults = document.getElementById('search-results');
        this.searchLoader = document.getElementById('search-loader');
        
        this.saveSettingsBtn = document.getElementById('save-settings-btn');
        this.qualitySelect = document.getElementById('quality-select');
        this.themeSelect = document.getElementById('theme-select');
        this.layoutSelect = document.getElementById('layout-select');
        
        this.toastEl = document.getElementById('toast');
        this.toastMessage = document.getElementById('toast-message');
        
        this.activeDownloadsList = document.getElementById('active-downloads-list');
        this.completedDownloadsList = document.getElementById('completed-downloads-list');
        
        // Player elements
        this.playerContainer = document.getElementById('video-player-container');
        this.playerTitle = document.getElementById('player-title');
        this.playerStatus = document.getElementById('player-status');
        this.playerCloseBtn = document.getElementById('player-close');
        this.videoEl = document.getElementById('main-video');
        
        // Player Settings
        this.playerSettingsBtn = document.getElementById('player-settings-btn');
        this.playerSettingsMenu = document.getElementById('player-settings-menu');
        this.playerQualitySelect = document.getElementById('player-quality-select');
        
        // Import Logic
        this.importAudioBtn = document.getElementById('import-audio-btn');
        this.importAudioInput = document.getElementById('import-audio-input');
        
        // Current Track Info
        this.currentVideoId = null;
        this.currentTitle = null;
        
        // YouTube Player setup
        this.youtubePlayerContainer = document.getElementById('youtube-player-wrapper');
        this.youtubePlayer = null;
        this.youtubeApiReady = false;
        window.onYouTubeIframeAPIReady = () => {
            this.youtubeApiReady = true;
        };
        
        // Dynamically load the API to prevent race conditions
        const tag = document.createElement('script');
        tag.src = "https://www.youtube.com/iframe_api";
        const firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
    }

    async fetchSuggestions(query) {
        if (!query.trim()) {
            this.hideSuggestions();
            return;
        }
        try {
            const response = await fetch(`/suggest?q=${encodeURIComponent(query)}`);
            const suggestions = await response.json();
            this.renderSuggestions(suggestions);
        } catch (err) {
            console.error('Failed to fetch suggestions:', err);
        }
    }

    renderSuggestions(suggestions) {
        let container = document.getElementById('search-suggestions');
        if (!container) {
            container = document.createElement('div');
            container.id = 'search-suggestions';
            container.className = 'suggestions-dropdown glass-panel';
            this.searchInput.parentNode.style.position = 'relative';
            this.searchInput.parentNode.appendChild(container);
        }
        
        if (!suggestions || suggestions.length === 0) {
            this.hideSuggestions();
            return;
        }
        
        container.innerHTML = '';
        suggestions.forEach(suggestion => {
            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.innerHTML = `<i data-lucide="sparkles"></i> <span>${suggestion}</span>`;
            div.addEventListener('click', () => {
                this.searchInput.value = suggestion;
                this.hideSuggestions();
                this.performSearch();
            });
            container.appendChild(div);
        });
        if (typeof lucide !== 'undefined') lucide.createIcons();
        container.style.display = 'block';
    }

    hideSuggestions() {
        const container = document.getElementById('search-suggestions');
        if (container) {
            container.style.display = 'none';
        }
    }

    initEventListeners() {
        // Navigation
        this.navItems.forEach(item => {
            item.addEventListener('click', () => {
                this.switchTab(item.dataset.target);
            });
        });
        
        // Import Logic
        if (this.importAudioBtn && this.importAudioInput) {
            this.importAudioBtn.addEventListener('click', () => {
                this.importAudioInput.click();
            });
            this.importAudioInput.addEventListener('change', (e) => {
                this.importLocalAudioFiles(e.target.files);
            });
        }

        // Search
        this.searchBtn.addEventListener('click', () => this.performSearch());
        this.searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.performSearch();
        });
        
        let searchTimeout;
        this.searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                this.performSearch();
            }, 500); // 500ms debounce
        });

        // Settings
        this.saveSettingsBtn.addEventListener('click', () => this.saveSettings());
        
        window.addEventListener('resize', () => {
            if (this.layoutMode === 'auto') {
                this.applyLayout();
            }
        });
        
        // Player
        this.playerCloseBtn.addEventListener('click', () => this.closePlayer());
        
        this.videoEl.addEventListener('play', () => {
            this.playerStatus.style.display = 'none';
        });
        this.videoEl.addEventListener('pause', () => {
            // Optional pause UI logic here
        });
        this.videoEl.addEventListener('error', (e) => {
            if (!this.videoEl.getAttribute('src')) return; // Ignore error when src is removed
            this.playerStatus.textContent = 'Error loading video';
            this.playerStatus.style.display = 'block';
            this.playerStatus.classList.add('text-error');
        });
        this.videoEl.addEventListener('ended', () => {
            this.playerStatus.textContent = 'Finished';
        });

        // Player Settings Sync
        this.playerQualitySelect.value = this.quality;
        this.playerSettingsBtn.addEventListener('click', () => {
            this.playerSettingsMenu.classList.toggle('hidden');
        });
        
        // Handle Quality Change from Player
        this.playerQualitySelect.addEventListener('change', (e) => {
            this.changeQuality(e.target.value);
            this.playerSettingsMenu.classList.add('hidden');
        });
        
        // Handle Quality Change from Global Settings
        this.qualitySelect.addEventListener('change', (e) => {
            this.changeQuality(e.target.value);
        });
        
        // Handle Theme Change
        if (this.themeSelect) {
            this.themeSelect.addEventListener('change', (e) => {
                this.applyTheme(e.target.value);
            });
        }
    }

    applyTheme(theme) {
        if (theme === 'light') {
            document.body.classList.add('light-mode');
        } else {
            document.body.classList.remove('light-mode');
        }
    }

    applyLayout() {
        if (this.layoutMode === 'mobile') {
            document.body.classList.remove('desktop-mode');
        } else {
            // Auto mode evaluates screen width
            if (window.innerWidth >= 768) {
                document.body.classList.add('desktop-mode');
            } else {
                document.body.classList.remove('desktop-mode');
            }
        }
    }

    changeQuality(newQuality) {
        if (newQuality === this.quality) return;
        
        this.quality = newQuality;
        localStorage.setItem('dl_quality', this.quality);
        this.qualitySelect.value = this.quality;
        this.playerQualitySelect.value = this.quality;

        const ytQualityMap = {
            '1080p': 'hd1080',
            '720p': 'hd720',
            '480p': 'large',
            '360p': 'medium',
            'Audio Only': 'small'
        };
        const ytQuality = ytQualityMap[this.quality] || 'default';
        
        // Reload stream if currently playing
        if (this.currentVideoId) {
            const isYouTube = this.currentVideoId.length === 11 && !this.currentVideoId.startsWith('http') && !this.currentVideoId.startsWith('offline_') && !this.currentVideoId.startsWith('imported_');
            
            if (isYouTube && this.youtubePlayer && typeof this.youtubePlayer.loadVideoById === 'function') {
                const currentTime = this.youtubePlayer.getCurrentTime ? this.youtubePlayer.getCurrentTime() : 0;
                this.youtubePlayer.loadVideoById({
                    videoId: this.currentVideoId,
                    startSeconds: currentTime,
                    suggestedQuality: ytQuality
                });
                this.showToast(`Switched quality to ${this.quality}`);
            } else if (!isYouTube) {
                const currentTime = this.videoEl.currentTime;
                const wasPaused = this.videoEl.paused;
                
                this.playerStatus.textContent = 'Switching quality...';
                this.playerStatus.style.display = 'block';
                
                // Set new source
                this.videoEl.src = `/stream?video_id=${encodeURIComponent(this.currentVideoId)}&quality=${encodeURIComponent(this.quality)}`;
                
                // Wait for metadata to load so we can jump to the correct time
                this.videoEl.onloadedmetadata = () => {
                    this.videoEl.currentTime = currentTime;
                    if (!wasPaused) {
                        this.videoEl.play().catch(e => console.error("Autoplay blocked", e));
                    }
                };
            }
        }
    }

    switchTab(tabId) {
        // Update nav UI
        this.navItems.forEach(item => {
            item.classList.toggle('active', item.dataset.target === tabId);
        });

        // Update pages UI
        this.pages.forEach(page => {
            page.classList.toggle('active', page.id === tabId);
        });
        
        // Re-render icons if needed
        lucide.createIcons();
    }

    loadSettings() {
        this.qualitySelect.value = this.quality;
        this.theme = localStorage.getItem('app_theme') || 'dark';
        this.themeSelect.value = this.theme;
        this.applyTheme(this.theme);
        
        this.layoutMode = localStorage.getItem('app_layout') || 'auto';
        if (this.layoutSelect) this.layoutSelect.value = this.layoutMode;
        this.applyLayout();
    }

    // --- Offline Database Methods ---
    initDatabase() {
        const request = indexedDB.open('MusicDownloaderDB', 1);
        
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains('offline_songs')) {
                db.createObjectStore('offline_songs', { keyPath: 'id' });
            }
        };
        
        request.onsuccess = (event) => {
            this.db = event.target.result;
            this.loadOfflineLibrary();
        };
        
        request.onerror = (event) => {
            console.error('IndexedDB error:', event.target.error);
        };
    }

    saveToOfflineLibrary(id, title, blob) {
        if (!this.db) return;
        const transaction = this.db.transaction(['offline_songs'], 'readwrite');
        const store = transaction.objectStore('offline_songs');
        const songData = {
            id: id,
            title: title,
            blob: blob,
            timestamp: Date.now()
        };
        store.put(songData);
        transaction.oncomplete = () => {
            this.loadOfflineLibrary();
        };
    }

    async getFromOfflineLibrary(id) {
        return new Promise((resolve, reject) => {
            if (!this.db) return reject("DB not initialized");
            const transaction = this.db.transaction(['offline_songs'], 'readonly');
            const store = transaction.objectStore('offline_songs');
            const request = store.get(id);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    deleteFromOfflineLibrary(id) {
        if (!this.db) return;
        const transaction = this.db.transaction(['offline_songs'], 'readwrite');
        const store = transaction.objectStore('offline_songs');
        store.delete(id);
        transaction.oncomplete = () => {
            this.loadOfflineLibrary();
            this.showToast("Song removed from offline library");
        };
    }

    loadOfflineLibrary() {
        if (!this.db) return;
        const container = document.getElementById('completed-downloads-list');
        if (!container) return;
        
        const transaction = this.db.transaction(['offline_songs'], 'readonly');
        const store = transaction.objectStore('offline_songs');
        const request = store.getAll();
        
        request.onsuccess = () => {
            const songs = request.result;
            if (songs.length === 0) {
                container.innerHTML = '<p class="empty-state">No offline songs saved yet.</p>';
                return;
            }
            
            // Sort by newest first
            songs.sort((a, b) => b.timestamp - a.timestamp);
            container.innerHTML = '';
            
            songs.forEach(song => {
                const card = document.createElement('div');
                card.className = 'result-card glass-panel';
                card.innerHTML = `
                    <div class="result-info">
                        <div class="result-title">${song.title}</div>
                        <div class="result-channel text-primary">Available Offline</div>
                    </div>
                    <div class="result-actions" style="gap: 0.5rem;">
                        <button class="btn-icon play-btn" style="color: var(--primary);" title="Play Offline">
                            <i data-lucide="play-circle"></i>
                        </button>
                        <button class="btn-icon delete-btn" style="color: #ef4444;" title="Delete">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </div>
                `;
                
                card.querySelector('.play-btn').addEventListener('click', () => {
                    this.playOfflineSong(song.id, song.title);
                });
                
                card.querySelector('.delete-btn').addEventListener('click', () => {
                    this.deleteFromOfflineLibrary(song.id);
                });
                
                container.appendChild(card);
            });
            lucide.createIcons();
        };
    }

    async playOfflineSong(id, title) {
        try {
            const song = await this.getFromOfflineLibrary(id);
            if (!song) throw new Error("Song not found in library");
            
            this.currentVideoId = 'offline_' + id;
            this.currentTitle = title;
            
            this.playerContainer.classList.remove('hidden');
            this.playerTitle.textContent = title + " (Offline)";
            this.playerStatus.classList.remove('hidden');
            this.playerStatus.textContent = 'Loading offline file...';
            
            const url = URL.createObjectURL(song.blob);
            this.currentObjectUrl = url;
            
            if (this.youtubePlayerContainer) this.youtubePlayerContainer.classList.add('hidden-player');
            this.videoEl.style.display = 'block';
            
            if (this.youtubePlayer && typeof this.youtubePlayer.stopVideo === 'function') {
                this.youtubePlayer.stopVideo();
            }
            
            this.videoEl.src = url;
            this.videoEl.play().then(() => {
                this.playerStatus.classList.add('hidden');
            }).catch(e => {
                console.error("Auto-play blocked or failed", e);
                this.playerStatus.textContent = 'Click play to start';
            });
            
            this.videoEl.onended = () => {
                if (this.currentObjectUrl === url) {
                    URL.revokeObjectURL(url);
                    this.currentObjectUrl = null;
                }
            };
        } catch (e) {
            this.showToast("Failed to play offline song");
            console.error(e);
        }
    }

    async importLocalAudioFiles(files) {
        if (!files || files.length === 0) return;
        
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const id = 'imported_' + Date.now() + '_' + i;
            const title = file.name.replace(/\.[^/.]+$/, "");
            this.saveToOfflineLibrary(id, title, file);
        }
        
        this.showToast(`Imported ${files.length} song(s) to Library`);
        this.importAudioInput.value = '';
    }

    saveSettings() {
        const newQuality = this.qualitySelect.value;
        this.changeQuality(newQuality);
        
        this.theme = this.themeSelect.value;
        localStorage.setItem('app_theme', this.theme);
        this.applyTheme(this.theme);
        
        this.layoutMode = this.layoutSelect.value;
        localStorage.setItem('app_layout', this.layoutMode);
        this.applyLayout();

        this.showToast('Settings saved successfully!');
    }

    showToast(message, duration = 3000) {
        this.toastMessage.textContent = message;
        this.toastEl.classList.remove('hidden');
        
        if (this.toastTimeout) clearTimeout(this.toastTimeout);
        
        this.toastTimeout = setTimeout(() => {
            this.toastEl.classList.add('hidden');
        }, duration);
    }

    async playSong(videoId, title) {
        this.currentVideoId = videoId;
        this.currentTitle = title;
        
        this.playerContainer.classList.remove('hidden');
        this.playerTitle.textContent = title;
        this.playerStatus.textContent = 'Loading video stream...';
        this.playerStatus.style.display = 'block';
        
        // Reset
        this.videoEl.pause();
        this.videoEl.src = '';
        this.videoEl.style.display = 'none';
        const isYouTube = videoId && videoId.length === 11 && !videoId.startsWith('http');

        const ytQualityMap = {
            '1080p': 'hd1080',
            '720p': 'hd720',
            '480p': 'large',
            '360p': 'medium',
            'Audio Only': 'small'
        };
        const ytQuality = ytQualityMap[this.quality] || 'default';

        if (isYouTube && this.youtubeApiReady) {
            if (this.youtubePlayerContainer) this.youtubePlayerContainer.classList.remove('hidden-player');
            this.videoEl.style.display = 'none';
            
            if (!this.youtubePlayer) {
                this.youtubePlayer = new YT.Player('youtube-player', {
                    height: '100%',
                    width: '100%',
                    videoId: videoId,
                    playerVars: {
                        'autoplay': 1,
                        'playsinline': 1,
                        'rel': 0
                    },
                    events: {
                        'onReady': (event) => {
                            event.target.setPlaybackQuality(ytQuality);
                            this.playerStatus.style.display = 'none';
                        }
                    }
                });
            } else if (typeof this.youtubePlayer.loadVideoById === 'function') {
                this.youtubePlayer.loadVideoById({
                    videoId: videoId,
                    suggestedQuality: ytQuality
                });
                this.playerStatus.style.display = 'none';
            }
        } else {
            if (this.youtubePlayerContainer) this.youtubePlayerContainer.classList.add('hidden-player');
            if (this.youtubePlayer && typeof this.youtubePlayer.stopVideo === 'function') {
                this.youtubePlayer.stopVideo();
            }
            try {
                this.videoEl.src = `/stream?video_id=${encodeURIComponent(videoId)}&quality=${encodeURIComponent(this.quality)}`;
                this.videoEl.style.display = 'block';
                this.videoEl.play().catch(e => {
                    console.error("Autoplay blocked", e);
                    this.playerStatus.textContent = "Click Play to start";
                });
            } catch (err) {
                this.playerStatus.textContent = 'Stream error';
                console.error(err);
            }
        }
    }

    closePlayer() {
        this.playerCloseBtn.addEventListener('click', () => {
            this.playerContainer.classList.add('hidden');
            this.videoEl.pause();
            this.videoEl.src = '';
            if (this.currentObjectUrl) {
                URL.revokeObjectURL(this.currentObjectUrl);
                this.currentObjectUrl = null;
            }
            if (this.youtubePlayer && typeof this.youtubePlayer.stopVideo === 'function') {
                this.youtubePlayer.stopVideo();
            }
        });
        this.playerContainer.classList.add('hidden');
        this.playerSettingsMenu.classList.add('hidden');
        this.currentVideoId = null;
        this.currentTitle = null;
    }

    async loadRecommendations(isAppend = false) {
        const recContainer = document.getElementById('home-recommendations');
        if (!recContainer) return;
        
        if (this.isLoadingRecommendations) return;
        this.isLoadingRecommendations = true;

        if (!isAppend) {
            recContainer.innerHTML = '<div style="text-align: center; padding: 20px; color: var(--text-muted); width: 100%; grid-column: 1 / -1;"><div class="spinner" style="margin: 0 auto 10px auto;"></div><p>Loading recommendations...</p></div>';
            this.usedQueries.clear();
        } else {
            const loaderId = 'rec-loader-' + Date.now();
            recContainer.insertAdjacentHTML('beforeend', `<div id="${loaderId}" class="loader-container" style="text-align: center; padding: 20px; color: var(--text-muted); width: 100%; grid-column: 1 / -1;"><div class="spinner" style="margin: 0 auto 10px auto;"></div><p>Loading more...</p></div>`);
        }
        
        let availableQueries = this.recommendationQueries.filter(q => !this.usedQueries.has(q));
        if (availableQueries.length === 0) {
            this.usedQueries.clear();
            availableQueries = this.recommendationQueries;
        }
        const query = availableQueries[Math.floor(Math.random() * availableQueries.length)];
        this.usedQueries.add(query);
        
        try {
            const response = await fetch(`/search?q=${encodeURIComponent(query)}`);
            const data = await response.json();
            
            if (data.error) throw new Error(data.error);
            
            if (!isAppend) {
                recContainer.innerHTML = ''; 
            } else {
                const loaders = recContainer.querySelectorAll('.loader-container');
                loaders.forEach(l => l.remove());
            }

            if (data.items && data.items.length > 0) {
                data.items.forEach(item => {
                    const card = document.createElement('div');
                    card.className = 'result-card glass-panel';
                    
                    const thumbnail = item.thumbnail ? `<img src="${item.thumbnail}" alt="thumbnail" class="result-thumb" loading="lazy">` : '';
                    
                    card.innerHTML = `
                        ${thumbnail}
                        <div class="result-info">
                            <div class="result-title">${item.title}</div>
                            <div class="result-channel">${item.channel} ${item.duration ? '• ' + item.duration : ''}</div>
                        </div>
                        <div class="result-actions">
                            <button class="btn-icon play-btn" title="Play Video">
                                <i data-lucide="play"></i>
                            </button>
                        </div>
                    `;
                    
                    const playBtn = card.querySelector('.play-btn');
                    playBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.playSong(item.id, item.title);
                    });
                    
                    card.addEventListener('click', () => {
                        this.playSong(item.id, item.title);
                    });
                    
                    recContainer.appendChild(card);
                });
                lucide.createIcons();
                this.setupInfiniteScroll();
            } else if (!isAppend) {
                recContainer.innerHTML = '<p class="empty-state" style="grid-column: 1 / -1;">No recommendations found.</p>';
            }
        } catch (error) {
            console.error('Failed to load recommendations', error);
            if (!isAppend) {
                recContainer.innerHTML = '<p class="empty-state text-error" style="grid-column: 1 / -1;">Failed to load recommendations.</p>';
            } else {
                const loaders = recContainer.querySelectorAll('.loader-container');
                loaders.forEach(l => l.innerHTML = '<p class="text-error" style="grid-column: 1 / -1;">Failed to load more. Scroll to try again.</p>');
            }
        } finally {
            this.isLoadingRecommendations = false;
        }
    }

    setupInfiniteScroll() {
        if (this.recObserver) {
            this.recObserver.disconnect();
        }
        const recContainer = document.getElementById('home-recommendations');
        if (!recContainer || !recContainer.lastElementChild) return;

        this.recObserver = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && !this.isLoadingRecommendations) {
                this.loadRecommendations(true);
            }
        }, { rootMargin: '100px' });

        this.recObserver.observe(recContainer.lastElementChild);
    }



    async performSearch() {
        const query = this.searchInput.value.trim();
        if (!query) {
            this.searchResults.innerHTML = '';
            return;
        }

        const platform = document.getElementById('platform-select')?.value || 'youtube';

        this.currentSearchQuery = query;
        this.searchResults.innerHTML = '';
        this.searchLoader.classList.remove('hidden');
        
        const recSection = document.getElementById('search-recommendations-section');
        const recContainer = document.getElementById('search-recommendations');
        if (recSection && recContainer) {
            recSection.classList.add('hidden');
            recContainer.innerHTML = '';
        }

        try {
            const response = await fetch(`/search?q=${encodeURIComponent(query)}&platform=${platform}`);
            const data = await response.json();
            
            if (this.currentSearchQuery !== query) return; // Ignore stale responses

            if (data.error) {
                throw new Error(data.error || 'API Error');
            }

            this.renderSearchResults(data.items);
            this.loadSearchRecommendations(query, platform);
        } catch (error) {
            if (this.currentSearchQuery !== query) return;
            console.error('Search error:', error);
            this.showToast(`Search failed. Is the local Python server running?`);
            this.searchResults.innerHTML = `<p class="empty-state text-error">Failed to fetch results.</p>`;
        } finally {
            if (this.currentSearchQuery === query) {
                this.searchLoader.classList.add('hidden');
            }
        }
    }

    async loadSearchRecommendations(originalQuery, platform) {
        const recSection = document.getElementById('search-recommendations-section');
        const recContainer = document.getElementById('search-recommendations');
        if (!recSection || !recContainer) return;

        // Display loader
        recSection.classList.remove('hidden');
        recContainer.innerHTML = '<div style="text-align: center; padding: 20px; color: var(--text-muted); width: 100%; grid-column: 1 / -1;"><div class="spinner" style="margin: 0 auto 10px auto;"></div><p>Finding similar songs...</p></div>';

        // Derive recommendation query
        // E.g., if original query is "Arijit Singh", the new query could be "Arijit Singh similar songs"
        // If it's a URL, we can't easily recommend, so just use a generic query
        let recQuery = originalQuery.startsWith('http') ? 'latest trending songs' : originalQuery + ' similar songs hits';

        try {
            const response = await fetch(`/search?q=${encodeURIComponent(recQuery)}&platform=${platform}`);
            const data = await response.json();
            
            if (this.currentSearchQuery !== originalQuery) return; // Stale

            if (data.error || !data.items || data.items.length === 0) {
                recSection.classList.add('hidden');
                return;
            }

            recContainer.innerHTML = '';

            // Render up to 5 recommendations
            const items = data.items.slice(0, 5);
            items.forEach(item => {
                const card = document.createElement('div');
                card.className = 'result-card glass-panel';
                
                const thumbnail = item.thumbnail ? `<img src="${item.thumbnail}" alt="thumbnail" class="result-thumb" loading="lazy">` : '';
                
                card.innerHTML = `
                    ${thumbnail}
                    <div class="result-info">
                        <div class="result-title">${item.title}</div>
                        <div class="result-channel">${item.channel} ${item.duration ? '• ' + item.duration : ''}</div>
                    </div>
                    <div class="result-actions">
                        <button class="btn-icon play-btn" title="Play Video">
                            <i data-lucide="play"></i>
                        </button>
                    </div>
                `;
                
                const playBtn = card.querySelector('.play-btn');
                playBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.playSong(item.id, item.title);
                });
                
                card.addEventListener('click', () => {
                    this.playSong(item.id, item.title);
                });
                
                recContainer.appendChild(card);
            });
            lucide.createIcons();

        } catch (error) {
            console.error('Failed to load search recommendations', error);
            recSection.classList.add('hidden');
        }
    }

    renderSearchResults(items) {
        if (!items || items.length === 0) {
            this.searchResults.innerHTML = '<p class="empty-state">No results found.</p>';
            return;
        }

        items.forEach(item => {
            const videoId = item.url || item.id;
            const title = item.title;
            const channel = item.channel;
            const thumbnail = item.thumbnail;
            
            const formatDuration = (seconds) => {
                if (!seconds) return '';
                const m = Math.floor(seconds / 60);
                const s = seconds % 60;
                return `${m}:${s.toString().padStart(2, '0')}`;
            };
            
            const formatViews = (views) => {
                if (!views) return '';
                if (views >= 1e6) return (views / 1e6).toFixed(1) + 'M';
                if (views >= 1e3) return (views / 1e3).toFixed(1) + 'K';
                return views.toString();
            };

            const durationStr = formatDuration(item.duration);
            const viewStr = formatViews(item.view_count);
            const metaStr = [viewStr ? `${viewStr} views` : '', channel].filter(Boolean).join(' • ');

            const card = document.createElement('div');
            card.className = 'result-card';
            card.innerHTML = `
                <div class="result-thumbnail-container">
                    <img src="${thumbnail}" alt="${title}" class="result-thumbnail">
                    ${durationStr ? `<div class="result-duration">${durationStr}</div>` : ''}
                </div>
                <div class="result-info">
                    <div>
                        <div class="result-title">${title}</div>
                        <div class="result-channel">${metaStr}</div>
                    </div>
                    <div class="result-actions" style="gap: 0.5rem;">
                        <button class="btn-download-small" onclick="app.playSong('${videoId}', '${title.replace(/'/g, "\\'")}')">
                            <i data-lucide="play-circle"></i> Play
                        </button>
                        <button class="btn-download-small" onclick="app.startDownload('${videoId}', '${title.replace(/'/g, "\\'")}')">
                            <i data-lucide="download-cloud"></i> Download
                        </button>
                    </div>
                </div>
            `;
            this.searchResults.appendChild(card);
        });
        
        // Re-init newly added icons
        lucide.createIcons();
    }

    async startDownload(videoId, title) {
        this.showToast(`Starting download: ${title}`);
        this.switchTab('download');
        
        if (Object.keys(this.activeDownloads).length === 0) {
            this.activeDownloadsList.innerHTML = '';
        }
        
        const downloadId = 'dl_' + videoId + '_' + Date.now();
        this.activeDownloads[downloadId] = {
            videoId,
            title,
            status: 'downloading', // 'downloading', 'paused', 'completed', 'failed'
            loaded: 0,
            total: null,
            chunks: [],
            controller: new AbortController()
        };
        
        const dlCard = document.createElement('div');
        dlCard.id = downloadId;
        dlCard.className = 'result-card';
        dlCard.style.flexDirection = 'column';
        dlCard.innerHTML = `
            <div style="display: flex; justify-content: space-between; width: 100%; align-items: center;">
                <div class="result-info">
                    <div class="result-title">${title}</div>
                    <div class="result-channel text-primary" id="status_${downloadId}">Connecting...</div>
                </div>
                <div style="display: flex; gap: 10px; align-items: center;">
                    <button class="btn-icon" id="pause_${downloadId}" style="color: var(--primary);" title="Pause">
                        <i data-lucide="pause-circle"></i>
                    </button>
                    <div class="spinner hidden" id="spinner_${downloadId}" style="width:20px;height:20px;border-width:2px;"></div>
                </div>
            </div>
            <div style="width: 100%; height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; margin-top: 10px; overflow: hidden;">
                <div id="progress_${downloadId}" style="width: 0%; height: 100%; background: var(--primary); transition: width 0.2s;"></div>
            </div>
        `;
        this.activeDownloadsList.prepend(dlCard);
        lucide.createIcons();
        
        const pauseBtn = document.getElementById(`pause_${downloadId}`);
        pauseBtn.addEventListener('click', () => {
            const state = this.activeDownloads[downloadId];
            if (state.status === 'downloading') {
                state.controller.abort();
                state.status = 'paused';
                pauseBtn.innerHTML = '<i data-lucide="play-circle"></i>';
                document.getElementById(`status_${downloadId}`).textContent = 'Paused';
                lucide.createIcons();
            } else if (state.status === 'paused') {
                state.status = 'downloading';
                state.controller = new AbortController();
                pauseBtn.innerHTML = '<i data-lucide="pause-circle"></i>';
                lucide.createIcons();
                this.runDownloadTask(downloadId);
            }
        });

        this.runDownloadTask(downloadId);
    }

    async runDownloadTask(downloadId) {
        const state = this.activeDownloads[downloadId];
        if (!state) return;
        
        const statusText = document.getElementById(`status_${downloadId}`);
        const progressBar = document.getElementById(`progress_${downloadId}`);
        const spinner = document.getElementById(`spinner_${downloadId}`);
        const pauseBtn = document.getElementById(`pause_${downloadId}`);
        
        if (spinner) spinner.classList.remove('hidden');
        if (statusText) statusText.textContent = state.loaded > 0 ? 'Resuming...' : 'Connecting...';
        
        try {
            const downloadUrl = `/stream?video_id=${state.videoId}&quality=Audio Only&download=1&title=${encodeURIComponent(state.title)}`;
            
            const headers = {};
            if (state.loaded > 0) {
                headers['Range'] = `bytes=${state.loaded}-`;
            }
            
            const response = await fetch(downloadUrl, {
                headers: headers,
                signal: state.controller.signal
            });
            
            if (!response.ok && response.status !== 206) throw new Error('Network response was not ok');
            
            if (!state.total) {
                const contentLength = response.headers.get('content-length');
                if (contentLength) {
                    state.total = parseInt(contentLength, 10) + state.loaded;
                }
            }
            
            // Extract filename on first run
            if (!state.filename) {
                state.filename = `${state.title}.m4a`;
                const disposition = response.headers.get('content-disposition');
                if (disposition) {
                    const match = disposition.match(/filename="?([^"]+)"?/);
                    if (match) state.filename = match[1];
                }
            }

            const reader = response.body.getReader();
            
            while (true) {
                const {done, value} = await reader.read();
                if (done) break;
                
                state.chunks.push(value);
                state.loaded += value.length;
                
                if (state.total) {
                    const percent = Math.round((state.loaded / state.total) * 100);
                    if (progressBar) progressBar.style.width = `${percent}%`;
                    if (statusText) statusText.textContent = `Downloading... ${percent}%`;
                } else {
                    if (statusText) statusText.textContent = `Downloading... ${(state.loaded / 1024 / 1024).toFixed(1)} MB`;
                }
            }
            
            // Done
            if (statusText) statusText.textContent = 'Saving file...';
            if (pauseBtn) pauseBtn.remove();
            
            const blob = new Blob(state.chunks, { type: 'audio/mp4' });
            this.saveToOfflineLibrary(state.videoId, state.title, blob);
            
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = state.filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            
            if (statusText) statusText.textContent = 'Download Complete';
            if (progressBar) progressBar.style.width = '100%';
            if (spinner) spinner.classList.add('hidden');
            
            this.showToast(`Completed: ${state.title}`);
            
            // Clean up the active download card after a short delay
            setTimeout(() => {
                this.finishDownload(downloadId, state.title, true);
            }, 2000);
            
        } catch (error) {
            if (error.name === 'AbortError') {
                console.log('Download paused by user');
                if (spinner) spinner.classList.add('hidden');
                return; // Expected abort, leave state as 'paused'
            }
            
            console.error('Download error:', error);
            if (statusText) {
                statusText.textContent = 'Download Failed';
                statusText.classList.replace('text-primary', 'text-error');
            }
            if (pauseBtn) pauseBtn.remove();
            if (spinner) {
                spinner.className = '';
                spinner.innerHTML = `<i data-lucide="x-circle" style="color: #ef4444;"></i>`;
                lucide.createIcons();
            }
            if (progressBar) progressBar.style.background = '#ef4444';
            
            this.showToast(`Failed: ${state.title}`);
            delete this.activeDownloads[downloadId];
        }
    }
    
    finishDownload(downloadId, title, success) {
        const el = document.getElementById(downloadId);
        if (el) el.remove();
        delete this.activeDownloads[downloadId];
        
        if (Object.keys(this.activeDownloads).length === 0) {
            this.activeDownloadsList.innerHTML = '<p class="empty-state">No active downloads</p>';
        }
    }
}

// Initialize App
const app = new MusicApp();
window.app = app; // Expose to window for inline onclick handlers
