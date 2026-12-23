// From the original LanschoolsucksOS page.
(function () {
        const win = document.body;
        const body = document.createElement('div');
        body.className = 'flex-1 flex bg-[#121216] text-slate-100 overflow-hidden';
        
        const experiences = [
          {
            id: 'stars',
            title: '100,000 Stars',
            badge: '3D Simulation',
            desc: 'Interactive 3D visualization of stellar neighborhoods and our solar system.',
            url: 'https://stars.chromeexperiments.com/'
          },
          {
            id: 'patatap',
            title: 'Patatap',
            badge: 'Audio / Visual',
            desc: 'Portable visual and auditory kinetic sound grid keyboard experience.',
            url: 'https://patatap.com/'
          },
          {
            id: 'poolsuite',
            title: 'Poolsuite FM',
            badge: 'Live Audio',
            desc: 'Vibey summer radio station with 80s aesthetics and smooth chill beats.',
            url: 'https://poolsuite.net/'
          },
          {
            id: 'histography',
            title: 'Histography',
            badge: 'Timeline',
            desc: 'Interactive timeline spanning 14 billion years of human history.',
            url: 'https://histography.io/'
          },
          {
            id: 'silk',
            title: 'Weave Silk',
            badge: 'Generative Art',
            desc: 'Interactive generative art canvas creating hypnotic glowing symmetry.',
            url: 'https://weavesilk.com/'
          },
          {
            id: 'scale',
            title: 'Scale of Universe',
            badge: 'Educational',
            desc: 'Explore the relative sizes of everything from quantum strings to the cosmos.',
            url: 'https://www.htwins.net/scale2/'
          }
        ];

        body.innerHTML = `
          <div class="w-80 border-r border-white/10 bg-black/40 backdrop-blur-2xl p-4 flex flex-col gap-3 overflow-y-auto shadow-2xl">
            <div class="flex items-center justify-between px-2 mb-1">
              <span class="text-[11px] uppercase tracking-wider font-extrabold text-slate-400">Arcade & Labs</span>
              <span class="px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold border border-sky-500/30">6 Curated</span>
            </div>
            <div data-arcade-list class="flex flex-col gap-3"></div>
          </div>
          <div class="flex-1 flex flex-col bg-black relative">
            <div class="absolute inset-0 flex items-center justify-center pointer-events-none opacity-30 text-xs font-mono text-slate-500">Loading interactive session...</div>
            <iframe data-arcade-iframe src="${experiences[0].url}" class="w-full flex-1 border-none bg-black relative z-10" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>
          </div>
        `;
        win.appendChild(body);

        const listContainer = body.querySelector('[data-arcade-list]');
        const iframe = body.querySelector('iframe');

        experiences.forEach((exp, idx) => {
          const item = document.createElement('div');
          item.className = `p-4 rounded-3xl cursor-pointer transition-all duration-300 flex flex-col gap-2 border ${idx === 0 ? 'bg-sky-500/15 border-sky-500/40 shadow-[0_0_25px_rgba(14,165,233,0.2)] text-sky-200' : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.08] hover:border-white/20 text-slate-300'}`;
          item.innerHTML = `
            <div class="flex items-center justify-between">
              <span class="font-bold text-[13px] text-white">${exp.title}</span>
              <span class="px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-slate-300">${exp.badge}</span>
            </div>
            <div class="text-[11.5px] text-slate-400 leading-snug">${exp.desc}</div>
          `;
          item.addEventListener('click', () => {
            [...listContainer.children].forEach(el => {
              el.className = 'p-4 rounded-3xl cursor-pointer transition-all duration-300 flex flex-col gap-2 border bg-white/[0.03] border-white/10 hover:bg-white/[0.08] hover:border-white/20 text-slate-300';
            });
            item.className = 'p-4 rounded-3xl cursor-pointer transition-all duration-300 flex flex-col gap-2 border bg-sky-500/15 border-sky-500/40 shadow-[0_0_25px_rgba(14,165,233,0.2)] text-sky-200';
            iframe.src = exp.url;
          });
          listContainer.appendChild(item);
        });
})()
