// From the original LanschoolsucksOS page.
(function () {
        const win = document.body;
        const body = document.createElement('div');
        body.className = 'flex-1 flex flex-col bg-[#12141a] text-slate-100 overflow-hidden relative';
        body.innerHTML = `
          <div class="flex-1 flex flex-col overflow-y-auto bg-neutral-950 p-6 space-y-6 custom-scrollbar" style="user-select:text;">
            <!-- Weather App Header Bar -->
            <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-neutral-900/60 border border-neutral-800/80 rounded-3xl p-5 backdrop-blur-sm">
              <div class="flex items-center space-x-3">
                <div class="w-10 h-10 rounded-2xl bg-blue-600 flex items-center justify-center font-bold text-lg text-white shadow-lg shadow-blue-500/20">W</div>
                <div>
                  <h2 class="font-bold text-base text-white flex items-center gap-2">
                    LsOS Weather Pro
                    <span class="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-950 text-blue-400 border border-blue-800/50">Live</span>
                  </h2>
                  <p class="text-xs text-neutral-400">Accurate forecasts & live radar</p>
                </div>
              </div>
              <div class="flex items-center space-x-2.5 w-full sm:w-auto">
                <div class="relative flex-1 sm:w-64">
                  <input type="text" data-weather-search placeholder="Search city or zip..." class="w-full bg-neutral-950 border border-neutral-800 rounded-2xl px-4 py-2 text-xs text-white placeholder-neutral-500 outline-none focus:border-blue-500 transition" />
                  <div data-weather-results class="absolute left-0 right-0 mt-2 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl hidden z-50 overflow-hidden max-h-48 custom-scrollbar"></div>
                </div>
                <button data-weather-unit class="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-2xl text-xs font-semibold text-neutral-200 transition">°F / mph</button>
              </div>
            </div>

            <!-- Alerts Container -->
            <div data-weather-alerts class="space-y-3"></div>

            <!-- Hero Weather & Metrics -->
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div class="lg:col-span-2 bg-neutral-900/60 border border-neutral-800/80 rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between backdrop-blur-sm shadow-xl">
                <div class="flex justify-between items-start">
                  <div>
                    <div class="flex items-center space-x-2 text-neutral-400 text-xs font-medium">
                      <span data-weather-loc class="text-white font-semibold text-base">Portland, Michigan</span>
                    </div>
                    <p data-weather-time class="text-xs text-neutral-500 mt-0.5">--</p>
                  </div>
                  <div data-weather-badge class="px-3 py-1 bg-neutral-800/80 border border-neutral-700/50 rounded-full text-xs font-medium text-neutral-300">Loading...</div>
                </div>

                <div class="my-6 flex items-center justify-between">
                  <div class="flex items-baseline space-x-3">
                    <span data-weather-temp class="text-6xl font-bold tracking-tighter text-white">--°</span>
                    <div class="space-y-1">
                      <p data-weather-highlow class="text-xs font-medium text-neutral-400">H: --° • L: --°</p>
                      <p data-weather-feels class="text-[11px] text-neutral-500">Feels like --°</p>
                    </div>
                  </div>
                  <div class="text-right">
                    <div data-weather-icon class="text-6xl mb-1">☀️</div>
                    <p data-weather-cond class="text-xs font-medium text-neutral-300">Clear</p>
                  </div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-neutral-800/80">
                  <div class="bg-neutral-950/40 border border-neutral-800/50 rounded-2xl p-3">
                    <p class="text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Wind</p>
                    <p data-weather-wind class="text-xs font-semibold text-white mt-1">--</p>
                  </div>
                  <div class="bg-neutral-950/40 border border-neutral-800/50 rounded-2xl p-3">
                    <p class="text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Humidity</p>
                    <p data-weather-humidity class="text-xs font-semibold text-white mt-1">--%</p>
                  </div>
                  <div class="bg-neutral-950/40 border border-neutral-800/50 rounded-2xl p-3">
                    <p class="text-[10px] font-medium text-neutral-500 uppercase tracking-wider">UV Index</p>
                    <p data-weather-uv class="text-xs font-semibold text-white mt-1">--</p>
                  </div>
                  <div class="bg-neutral-950/40 border border-neutral-800/50 rounded-2xl p-3">
                    <p class="text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Pressure</p>
                    <p data-weather-pressure class="text-xs font-semibold text-white mt-1">-- hPa</p>
                  </div>
                </div>
              </div>

              <!-- Sun & AQI -->
              <div class="space-y-6 flex flex-col justify-between">
                <div class="bg-neutral-900/60 border border-neutral-800/80 rounded-3xl p-6 backdrop-blur-sm flex-1 shadow-xl">
                  <div class="flex items-center justify-between mb-3">
                    <h3 class="text-xs font-semibold text-neutral-200">Air Quality Index</h3>
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-950 text-emerald-400 border border-emerald-800/50" data-aqi-badge>--</span>
                  </div>
                  <div class="flex items-baseline space-x-2 my-1">
                    <span class="text-3xl font-bold text-white" data-aqi>--</span>
                    <span class="text-[10px] text-neutral-400">US AQI</span>
                  </div>
                  <p class="text-[11px] text-neutral-400 mt-2" data-aqi-text></p>
                </div>

                <div class="bg-neutral-900/60 border border-neutral-800/80 rounded-3xl p-6 backdrop-blur-sm flex-1 shadow-xl">
                  <h3 class="text-xs font-semibold text-neutral-200 mb-3">Sun & Daylight</h3>
                  <div class="grid grid-cols-2 gap-4">
                    <div><p class="text-[10px] text-neutral-500">Sunrise</p><p data-weather-sunrise class="text-sm font-semibold text-white mt-1">--:--</p></div>
                    <div><p class="text-[10px] text-neutral-500">Sunset</p><p data-weather-sunset class="text-sm font-semibold text-white mt-1">--:--</p></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Hourly Forecast -->
            <div class="bg-neutral-900/60 border border-neutral-800/80 rounded-3xl p-6 backdrop-blur-sm shadow-xl">
              <h3 class="text-xs font-semibold text-neutral-200 mb-4">Hourly Forecast (Next 24 Hours)</h3>
              <div data-weather-hourly class="flex space-x-4 overflow-x-auto pb-2 custom-scrollbar"></div>
            </div>

            <!-- 10-Day Forecast -->
            <div class="bg-neutral-900/60 border border-neutral-800/80 rounded-3xl p-6 backdrop-blur-sm shadow-xl">
              <h3 class="text-xs font-semibold text-neutral-200 mb-4">10-Day Extended Forecast</h3>
              <div data-weather-daily class="space-y-3"></div>
            </div>
          </div>
        `;
        win.appendChild(body);

        let curLat = 42.8648, curLon = -84.9125, curName = "Portland, Michigan", imperial = true;
        const wLoc = body.querySelector('[data-weather-loc]');
        const wTime = body.querySelector('[data-weather-time]');
        const wBadge = body.querySelector('[data-weather-badge]');
        const wTemp = body.querySelector('[data-weather-temp]');
        const wHighLow = body.querySelector('[data-weather-highlow]');
        const wFeels = body.querySelector('[data-weather-feels]');
        const wIcon = body.querySelector('[data-weather-icon]');
        const wCond = body.querySelector('[data-weather-cond]');
        const wWind = body.querySelector('[data-weather-wind]');
        const wHum = body.querySelector('[data-weather-humidity]');
        const wUv = body.querySelector('[data-weather-uv]');
        const wPress = body.querySelector('[data-weather-pressure]');
        const wSunrise = body.querySelector('[data-weather-sunrise]');
        const wSunset = body.querySelector('[data-weather-sunset]');
        const wHourly = body.querySelector('[data-weather-hourly]');
        const wDaily = body.querySelector('[data-weather-daily]');
        const wSearch = body.querySelector('[data-weather-search]');
        const wResults = body.querySelector('[data-weather-results]');
        const wUnitBtn = body.querySelector('[data-weather-unit]');

        const getWeatherDetails = (code) => {
          const mapCode = {
            0: { text: "Clear Sky", icon: "☀️", badge: "Sunny" },
            1: { text: "Mainly Clear", icon: "🌤️", badge: "Fair" },
            2: { text: "Partly Cloudy", icon: "⛅", badge: "Cloudy" },
            3: { text: "Overcast", icon: "☁️", badge: "Overcast" },
            45: { text: "Foggy", icon: "🌫️", badge: "Fog" },
            51: { text: "Light Drizzle", icon: "🌦️", badge: "Drizzle" },
            61: { text: "Slight Rain", icon: "🌦️", badge: "Rain" },
            63: { text: "Moderate Rain", icon: "🌧️", badge: "Rain" },
            65: { text: "Heavy Rain", icon: "🌧️", badge: "Heavy Rain" },
            71: { text: "Slight Snow", icon: "🌨️", badge: "Snow" },
            95: { text: "Thunderstorm", icon: "⚡", badge: "Storm" }
          };
          return mapCode[code] || { text: "Fair", icon: "🌤️", badge: "Normal" };
        };

        const loadWeather = async (lat, lon, name) => {
          curLat = lat; curLon = lon; curName = name;
          wLoc.textContent = name;
          const tUnit = imperial ? 'fahrenheit' : 'celsius';
          const wUnit = imperial ? 'mph' : 'kmh';
          try {
            const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,surface_pressure,wind_speed_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&temperature_unit=${tUnit}&wind_speed_unit=${wUnit}&timezone=auto`);
            const data = await res.json();
            const cur = data.current;
            const daily = data.daily;
            const det = getWeatherDetails(cur.weather_code);

            wTemp.textContent = `${Math.round(cur.temperature_2m)}°`;
            wFeels.textContent = `Feels like ${Math.round(cur.apparent_temperature)}°`;
            wCond.textContent = det.text;
            wIcon.textContent = det.icon;
            wBadge.textContent = det.badge;
            wHighLow.textContent = `H: ${Math.round(daily.temperature_2m_max[0])}° • L: ${Math.round(daily.temperature_2m_min[0])}°`;
            wWind.textContent = `${Math.round(cur.wind_speed_10m)} ${imperial ? 'mph' : 'km/h'}`;
            wHum.textContent = `${cur.relative_humidity_2m}%`;
            wUv.textContent = `${daily.uv_index_max[0] || 'N/A'}`;
            wPress.textContent = `${Math.round(cur.surface_pressure)} hPa`;

            const fmt = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            wSunrise.textContent = fmt(daily.sunrise[0]);
            wSunset.textContent = fmt(daily.sunset[0]);
            wTime.textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

            wHourly.innerHTML = '';
            const nowH = new Date().getHours();
            for (let i = nowH; i < nowH + 24; i++) {
              if (data.hourly.time[i]) {
                const ht = new Date(data.hourly.time[i]).toLocaleTimeString([], { hour: 'numeric' });
                const htp = Math.round(data.hourly.temperature_2m[i]);
                const hd = getWeatherDetails(data.hourly.weather_code[i]);
                const el = document.createElement('div');
                el.className = "flex flex-col items-center justify-between p-3 bg-neutral-950/40 border border-neutral-800/50 rounded-2xl min-w-[76px]";
                el.innerHTML = `<span class="text-xs text-neutral-400 font-medium">${ht}</span><span class="text-2xl my-2">${hd.icon}</span><span class="text-sm font-bold text-white">${htp}°</span>`;
                wHourly.appendChild(el);
              }
            }

            wDaily.innerHTML = '';
            for (let i = 0; i < 10; i++) {
              if (daily.time[i]) {
                const dObj = new Date(daily.time[i]);
                const dName = i === 0 ? 'Today' : dObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
                const dd = getWeatherDetails(daily.weather_code[i]);
                const dm = Math.round(daily.temperature_2m_max[i]);
                const dn = Math.round(daily.temperature_2m_min[i]);
                const row = document.createElement('div');
                row.className = "flex items-center justify-between py-2.5 px-3 bg-neutral-950/40 border border-neutral-800/40 rounded-2xl text-xs";
                row.innerHTML = `<span class="font-semibold text-neutral-300 w-28">${dName}</span><div class="flex items-center space-x-2"><span class="text-base">${dd.icon}</span><span class="text-neutral-400">${dd.text}</span></div><div class="flex items-center space-x-3 font-semibold"><span class="text-white">${dm}°</span><span class="text-neutral-500">${dn}°</span></div>`;
                wDaily.appendChild(row);
              }
            }
          } catch { wBadge.textContent = 'Offline'; wCond.textContent = "Couldn't load the forecast"; }
          loadAir(lat, lon);
        };

        const loadAir = async (lat, lon) => {
          const num = body.querySelector('[data-aqi]'), badge = body.querySelector('[data-aqi-badge]'), text = body.querySelector('[data-aqi-text]');
          try {
            const res = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi&timezone=auto`);
            const aqi = (await res.json()).current.us_aqi;
            const [, name, note] = [
              [50, 'Good', 'Air quality is satisfactory and poses little or no risk.'],
              [100, 'Moderate', 'Fine for most people. Very sensitive people may notice it.'],
              [150, 'Sensitive', 'Unhealthy for sensitive groups.'],
              [200, 'Unhealthy', 'Everyone may start to feel effects.'],
              [300, 'Very Unhealthy', 'Health alert. Limit time outside.'],
              [Infinity, 'Hazardous', 'Emergency conditions. Stay inside.']
            ].find(([max]) => aqi <= max);
            num.textContent = Math.round(aqi); badge.textContent = name; text.textContent = note;
          } catch { num.textContent = '--'; badge.textContent = '--'; text.textContent = "Couldn't load air quality."; }
        };

        wSearch.addEventListener('input', async (e) => {
          const q = e.target.value.trim();
          if (q.length < 2) { wResults.classList.add('hidden'); return; }
          try {
            const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`);
            const data = await res.json();
            if (data && data.results) {
              wResults.innerHTML = '';
              data.results.forEach(c => {
                const item = document.createElement('div');
                item.className = "px-4 py-2.5 hover:bg-neutral-800 cursor-pointer text-xs text-neutral-200 border-b border-neutral-800/50 last:border-0";
                item.textContent = `${c.name}, ${c.admin1 || ''} (${c.country || ''})`;
                item.addEventListener('click', () => {
                  loadWeather(c.latitude, c.longitude, `${c.name}, ${c.country || c.admin1}`);
                  wResults.classList.add('hidden');
                  wSearch.value = '';
                });
                wResults.appendChild(item);
              });
              wResults.classList.remove('hidden');
            } else { wResults.classList.add('hidden'); }
          } catch {}
        });

        wUnitBtn.addEventListener('click', () => {
          imperial = !imperial;
          wUnitBtn.textContent = imperial ? '°F / mph' : '°C / kmh';
          loadWeather(curLat, curLon, curName);
        });

        loadWeather(curLat, curLon, curName);
})()
