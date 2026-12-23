// From the original LanschoolsucksOS page.
(function () {
        const win = document.body;
        const body = document.createElement('div');
        body.className = 'flex-1 flex flex-col bg-[#16161a] text-slate-100 overflow-hidden';
        body.innerHTML = `
          <div class="h-14 bg-black/40 backdrop-blur-xl border-b border-white/10 flex items-center px-6 gap-5 shadow-lg">
            <span class="text-xs font-bold text-slate-300 flex items-center gap-2">🎨 Color:</span>
            <input type="color" data-color value="#38bdf8" class="w-9 h-9 rounded-full border border-white/20 bg-transparent cursor-pointer shadow" />
            <span class="text-xs font-bold text-slate-300 ml-3">Size:</span>
            <input type="range" data-size min="1" max="50" value="6" class="w-32 accent-sky-500" />
            <button data-tool="brush" class="px-5 py-2.5 rounded-full bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-500/30 transition">Brush</button>
            <button data-tool="eraser" class="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold transition">Eraser</button>
            <div class="flex-1"></div>
            <button data-clear class="px-5 py-2.5 rounded-full bg-rose-600/80 hover:bg-rose-500 text-xs font-bold text-white shadow-md shadow-rose-600/30 transition">Clear Canvas</button>
          </div>
          <div class="flex-1 relative bg-[#0e0e12] overflow-hidden flex items-center justify-center p-6">
            <canvas style="touch-action:none;max-width:100%;max-height:100%" class="bg-black shadow-2xl rounded-3xl border border-white/10 cursor-crosshair"></canvas>
          </div>
        `;
        win.appendChild(body);

        const canvas = body.querySelector('canvas');
        const ctx = canvas.getContext('2d');
        const colorInput = body.querySelector('[data-color]');
        const sizeInput = body.querySelector('[data-size]');
        const brushBtn = body.querySelector('[data-tool="brush"]');
        const eraserBtn = body.querySelector('[data-tool="eraser"]');
        const clearBtn = body.querySelector('[data-clear]');

        canvas.width = 800;
        canvas.height = 460;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        let drawing = false;
        let isEraser = false;

        brushBtn.addEventListener('click', () => { isEraser = false; brushBtn.className = 'px-5 py-2.5 rounded-full bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-500/30 transition'; eraserBtn.className = 'px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold transition'; });
        eraserBtn.addEventListener('click', () => { isEraser = true; eraserBtn.className = 'px-5 py-2.5 rounded-full bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-500/30 transition'; brushBtn.className = 'px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold transition'; });
        clearBtn.addEventListener('click', () => { ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, canvas.width, canvas.height); });

        const getPos = (e) => {
          const rect = canvas.getBoundingClientRect();
          return { x: (e.clientX - rect.left) * canvas.width / rect.width, y: (e.clientY - rect.top) * canvas.height / rect.height };
        };

        canvas.addEventListener('pointerdown', (e) => { drawing = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); });
        canvas.addEventListener('pointermove', (e) => {
          if (!drawing) return;
          const p = getPos(e);
          ctx.lineWidth = sizeInput.value;
          ctx.lineCap = 'round';
          ctx.strokeStyle = isEraser ? '#000000' : colorInput.value;
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        });
        window.addEventListener('pointerup', () => { drawing = false; });
})()
