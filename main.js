        const $ = id => document.getElementById(id)
        const canvas = $("canvas")
        const ctx = canvas.getContext("2d")
        const video = document.createElement("video")
        video.playsInline = true
        video.muted = true
        const samp = document.createElement("canvas")
        const sctx = samp.getContext("2d", {willReadFrequently: true})
        
        function resize(){
            canvas.width = innerWidth
            canvas.height = innerHeight
        }
        resize()
        addEventListener("resize", resize)
        let source = null
        let srcH = 0
        let srcW = 0
        let live=  false
        let particles = []
        let yaw = 0
        let zoom = 1
        let pitch = 0
        let burst = 0
        let nextBurst = 0
        let asciiMode = false
        let frame = 0
        const mouse = {
            x:-999,
            y:-999
        }    
        const asciichars = ".,:;ilrjtfxzcvunoea#$@WM!<>:;/}{}" 
        
        
        function reaadmain(t){
            const on = id => $(id).checked
            return{
                mode: $("mode").value, 
                style: $("style").value,
                depth: +$("depth").value, 
                light: +$("light").value / 100, 
                trackers: +$("tracker").value,
                sweep: on("autodis") ? 0.5 + 0.5 * Math.sin(t * 0.45 - 1.2) : $("dis").value / 100,
                sway: on("sway"), 
                repel: on("repel"), 
                track: on("track"), 
                links: on("links"), 
                coords: on("coords"), 
                scan: on("scan"),
                trails: on("trails"), 
                marks: on("marks"), 
                white: on("white"), 
                negative: on("negative")
            }
        }

       
        function grab() {
            sctx.save()
            if (live) { 
                sctx.translate(samp.width, 0); sctx.scale(-1, 1)
             }   
             sctx.drawImage(source, 0, 0, samp.width, samp.height)
             sctx.restore()
             return sctx.getImageData(0, 0, samp.width, samp.height).data
        }

        class particle{
            constructor(u,v,x,y,side,from){
                this.u = u;
                this.v=  v;
                this.side = side;
                this.seed = Math.random();
                this.originx=  x
                this.originy=  y
                this.x = from?from.x : (Math.random() - 0.5) * 1600;
                this.y = from?from.y : (Math.random() - 0.5) * 1200;
                this.z = from?from.z : (Math.random() - 0.5) * 1600;
                this.vx = this.vy = this.vz = 0;
                this.sx = this.sy = this.sz = 0;
            }
            setcolor(r, g, b) {                       
            this.r = r
            this.g = g
            this.b = b;
            this.brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255
        }
        update(t,o){
            const s = this.seed;
            let targetx = this.originx
            let targety = this.originy
            let targetz = (this.brightness - 0.5) * o.depth * 2
            const d = Math.max(0, Math.min(1, (o.sweep - (1 - this.side) * 0.6) * 2.5))
            if (o.style === "travel") {             
                targetx += d * (300 + s * 700)
                targety += d * Math.sin(t + s * 20) * 180
                targetz += d * (s - 0.5) * 900
            } 
            else if (o.style === "swarm") {
                const a = t * 1.2 + s * 6.28, r = 250 + s * 350
                targetx += d * Math.cos(a) * r 
                targety += d * Math.sin(a * 1.3) * r
                targetz += d * Math.sin(a) * 400
            } 
            else {                                
                targetx += d * Math.sin(s * 30) * 40
                targety += d * (200 + s * 700)
                targetz += d * (s - 0.5) * 200
            }
            let spring = 0.03
            let wobble = 0.08
            if (o.mode === "drift"){ 
                wobble = 0.16
            }              
            if (o.mode === "gather"){ 
                spring = 0.06; wobble = 0
             } 
            this.vx += (targetx - this.x) * spring + Math.sin(t + this.originy * 0.02) * wobble
            this.vy += (targety - this.y) * spring + Math.cos(t + this.originx * 0.02) * wobble
            this.vz += (targetz - this.z) * spring

            if (burst > 0.01) {
                const k = burst * (0.5 + s) * 2;
                this.vx += this.originx * 0.004 * k
                this.vy += this.originy * 0.004 * k
                this.vz += (s - 0.5) * 30 * k
            }
            if (o.repel && this.sz > 0) {
                const dx = this.sx - mouse.x
                const dy = this.sy - mouse.y
                const dist = Math.hypot(dx, dy)
                if (dist < 130 && dist > 1) {
                    const f = (1 - dist / 130) * 4;                     
                    this.vx += dx / dist * f; this.vy += dy / dist * f
                }
            }
            this.vx *= 0.88; this.vy *= 0.88; this.vz *= 0.88;      
            this.x += this.vx; this.y += this.vy; this.z += this.vz
  
        }
        draw(cam, o, scanX) {
            const x1 =  this.x * cam.cosY + this.z * cam.sinY
            const z1 = -this.x * cam.sinY + this.z * cam.cosY
            const y2 =  this.y * cam.cosP - z1 * cam.sinP
            const z2 =  this.y * cam.sinP + z1 * cam.cosP + 900 / zoom
            if (z2 < 50){ 
                this.sz = 0; return 
            }                          
            const scale = 900 / z2                                        
            const X = canvas.width / 2 + x1 * scale, Y = canvas.height / 2 + y2 * scale
            this.sx = X; this.sy = Y; this.sz = z2
            let { r, g, b } = this
            if (o.negative) { 
                r = 255 - r
                g = 255 - g 
                b = 255 - b 
            }
            const k = Math.max(0.35, Math.min(1.2, 1.5 - z2 / 1400)) * o.light
            r = Math.min(255, r * k) | 0
            g = Math.min(255, g * k) | 0
            b = Math.min(255, b * k) | 0
            let size = 2 * scale + 1
            if (o.scan && Math.abs(X - scanX) < 16) { 
                r = g = b = o.white ? 0 : 255; size *= 1.8
            }
            ctx.fillStyle = `rgb(${r},${g},${b})`
            if (asciiMode){
                ctx.fillText(asciichars[Math.floor(this.brightness * (asciichars.length - 1))], X, Y)
            }
            else ctx.fillRect(X, Y, size, size)
        }
        }

        function createportrait() {
            if (!source){
                return
            }
            const old = particles
            particles = []
            const step = (10 - +$("dense").value) * (asciiMode ? 2 : 1)
            const size = live ? 300 : 420, s = Math.min(size / srcW, size / srcH);
            const w = samp.width = Math.floor(srcW * s), h = samp.height = Math.floor(srcH * s)
            const data = grab()
            for (let y = 0; y < h; y += step) {
                for (let x = 0; x < w; x += step) {
                    const i = (y * w + x) * 4
                    if (data[i + 3] < 100) continue
                    const from = old.length ? old[particles.length % old.length] : null
                    const p = new particle(x, y, (x - w / 2) * 2.2, (y - h / 2) * 2.2, x / w, from)
                    p.setcolor(data[i], data[i + 1], data[i + 2])
                    particles.push(p)
                }
            }
        }
        function refreshColors() {                  
            const data = grab(), w = samp.width
            for (const p of particles) {
                const i = (p.v * w + p.u) * 4
                p.setcolor(data[i], data[i + 1], data[i + 2])
            }
        }
        function setsource(src, w, h, isLive) { 
            source = src
            srcW = w
            srcH = h
            live = isLive
            createportrait() 
        }
        function stopcamera() {
            if (video.srcObject){ 
                video.srcObject.getTracks().forEach(t => t.stop())
                video.srcObject = null 
            }
        }
        function loadfile(file) {
            if (!file || !file.type.startsWith("image/")){
                return
            }
            const im = new Image()
            im.onload = () => { stopcamera(); setsource(im, im.width, im.height, false); }
            im.src = URL.createObjectURL(file)
        }
        $("camera").onclick = async () => {
            try {
                video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
                await video.play()
                setsource(video, video.videoWidth, video.videoHeight, true)
            } catch (e) { 
                // whatever
            }
        }
        $("upload").onchange = e => loadfile(e.target.files[0])
        $("dense").onchange = createportrait
        $("ascii").onchange = e => { asciiMode = e.target.checked
             createportrait() }
        addEventListener("dragover", e => e.preventDefault())
        addEventListener("drop", e => { e.preventDefault(); loadfile(e.dataTransfer.files[0]); })
        addEventListener("keydown", e => { if (e.key === "s" || e.key === "S") burst = 1; })
        let dragging = false
        let lastX
        let lastY
        let moved = 0
        canvas.onpointerdown = e => { dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; }
        addEventListener("pointerup", () => { if (dragging && moved < 5) burst = 1; dragging = false; })
        canvas.onpointerleave = () => { mouse.x = -999; }
        addEventListener("pointermove", e => {
            mouse.x = dragging ? -999 : e.clientX
            mouse.y = e.clientY
            if (!dragging) {
                return
            }
            const dx = e.clientX - lastX, dy = e.clientY - lastY
            moved += Math.abs(dx) + Math.abs(dy);
            yaw += dx * 0.006
            pitch = Math.max(-1.4, Math.min(1.4, pitch + dy * 0.006))
            lastX = e.clientX
            lastY = e.clientY
        })
        canvas.addEventListener("wheel", e => {
            zoom = Math.max(0.3, Math.min(4, zoom * (e.deltaY > 0 ? 0.93 : 1.07)))
            e.preventDefault()
        }, { passive: false })

        function drawOverlays(o, ink, scanX) {
            ctx.strokeStyle = ink
            ctx.fillStyle = ink
            ctx.lineWidth = 1
            ctx.font = "9px monospace"; ctx.textAlign = "left"
            if (o.scan) {                             
                ctx.globalAlpha = 0.4
                ctx.beginPath()
                ctx.moveTo(scanX, 0)
                ctx.lineTo(scanX, canvas.height)
                ctx.stroke()
            }
            if (o.marks) {                            
                ctx.globalAlpha = 0.5
                for (let i = 0; i < particles.length; i += 25) {
                    if (particles[i].sz > 0){
                        ctx.fillText("+", particles[i].sx - 3, particles[i].sy + 3)
                }}
            }
            if (o.track) {                            
                const list = []
                for (let i = 0; i < o.trackers; i++) {
                    const p = particles[Math.floor((i + 0.5) * particles.length / o.trackers)]
                    if (p.sz > 0){
                        list.push(p)
                    }
                }
                if (o.links) {                         
                    ctx.globalAlpha = 0.35
                    ctx.beginPath()
                    list.forEach((p, n) => n ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy))
                    ctx.stroke()
                }
                ctx.globalAlpha = 0.9
                const f = v => (v >= 0 ? "+" : "") + (v / 460).toFixed(2)
                list.forEach((p, n) => {
                    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {  
                        const x = p.sx + a * 9, y = p.sy + b * 9
                        ctx.beginPath(); ctx.moveTo(x - a * 4, y); ctx.lineTo(x, y); ctx.lineTo(x, y - b * 4); ctx.stroke()
                    }
                    if (o.coords){
                        ctx.fillText(`${String(n + 1).padStart(2, "0")} ${f(p.x)} ${f(p.y)} ${f(p.z)}`, p.sx + 14, p.sy - 12);
            }})
        }
        ctx.globalAlpha = 1
        }
        function animate(now) {
            requestAnimationFrame(animate)
            const t = now * 0.001
            const o = reaadmain(t)
            if (o.mode === "splash" && t > nextBurst){ 
                burst = 1
                nextBurst = t + 4
            }   
            burst *= 0.9
            const a = yaw + (o.sway && !dragging ? Math.sin(t * 0.35) * 0.5 : 0)
            const cam = { cosY: Math.cos(a), sinY: Math.sin(a), cosP: Math.cos(pitch), sinP: Math.sin(pitch) }
            const bg = o.white ? 255 : 0, ink = o.white ? "#000" : "#fff"
            ctx.fillStyle = `rgba(${bg},${bg},${bg},${o.trails ? 0.25 : 1})`
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            if (!particles.length){
                ctx.fillStyle = ink; ctx.font = "16px sans-serif"; ctx.textAlign = "center"
                ctx.fillText("CHOOSE A PHOTO OR TURN ON THE CAMERA", canvas.width / 2, canvas.height / 2)
                return
            }
            if (live && frame++ % 2 === 0){
                refreshColors()
            }
            const scanX = ((t * 0.12) % 1) * canvas.width        
            ctx.font = "9px monospace"; ctx.textAlign = "center" 
            for (const p of particles) { p.update(t, o); p.draw(cam, o, scanX) }
            drawOverlays(o, ink, scanX)
        }
        requestAnimationFrame(animate)
