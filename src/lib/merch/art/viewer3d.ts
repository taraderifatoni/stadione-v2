// Penampil jersey 3D: kain hasil simulasi pola, cahaya studio, dan desain pembeli di lembar pola.
// Hanya untuk peramban dan dimuat lewat import dinamis. Gambar hanya dihitung saat ada yang berubah.
import * as T from "three"
import { drawAtlas } from "./atlas"
import { isSlow, uvToArt } from "./fit3d"
import type { RenderInput } from "./render"

const FILES = "/merch/3d"
/** Kerapatan pola rajut relatif terhadap lembar pola masing-masing. */
const JERSEY = { file: "jersey-v1.bin", detail: "jersey-detail-v1.webp", knit: "91.2", vertices: 25410, indices: 146484, origin: [-0.330318, -0.154609, 0.814638], size: 0.728336 }
const SHORTS = { file: "celana-v1.bin", detail: "celana-detail-v1.webp", knit: "60.8", vertices: 9787, indices: 54882, origin: [-0.169815, -0.109924, 0.508128], size: 0.373825 }
type MeshInfo = typeof JERSEY
const FOV = 21.5

export interface Viewer3d {
  canvas: HTMLCanvasElement
  paint(input: RenderInput, selected?: string | null): void
  /** Putar ke depan atau belakang. */
  face(back: boolean, animate: boolean): void
  isBack(): boolean
  rotate(dx: number, dy: number): void
  /** Lepas setelah digeser; `speed` meneruskan putaran sebentar. */
  release(speed: number): void
  shorts(show: boolean): void
  pick(clientX: number, clientY: number): ReturnType<typeof uvToArt>
  /** Waktu nyata per gambar, termasuk kerja kartu grafis. */
  measure(): number[]
  dispose(): void
}

/** Berkas kain: selisih antartitik per bidang byte, dimampatkan gzip. */
async function loadMesh(info: MeshInfo, signal: AbortSignal): Promise<T.BufferGeometry> {
  const res = await fetch(`${FILES}/${info.file}`, { signal })
  if (!res.ok || !res.body) throw new Error("mesh")
  const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())
  const nv = info.vertices, ni = info.indices
  let o = 0
  const words = (n: number) => {
    const a = new Int32Array(n)
    let v = 0
    for (let i = 0; i < n; i++) {
      const z = raw[o + i] | (raw[o + n + i] << 8)
      v += (z >>> 1) ^ -(z & 1)
      a[i] = v
    }
    o += 2 * n
    return a
  }
  const bytes = (n: number) => {
    const a = new Uint8Array(n)
    let v = 0
    for (let i = 0; i < n; i++) { v = (v + raw[o + i]) & 255; a[i] = v }
    o += n
    return a
  }
  const px = words(nv), py = words(nv), pz = words(nv), tu = words(nv), tv = words(nv)
  const nx = bytes(nv), ny = bytes(nv), nz = bytes(nv), outer = bytes(nv), inner = bytes(nv)
  const index = words(ni)
  if (o !== raw.length) throw new Error("mesh")
  const position = new Float32Array(nv * 3), uv = new Float32Array(nv * 2)
  const normal = new Int8Array(nv * 4), ao = new Uint8Array(nv * 4)
  const k = info.size / 16383
  const signed = (v: number) => (v << 24) >> 24
  for (let i = 0; i < nv; i++) {
    // Simulasi memakai z ke atas; three.js memakai y ke atas.
    position[i * 3] = px[i] * k + info.origin[0]
    position[i * 3 + 1] = pz[i] * k + info.origin[2] - 1.17
    position[i * 3 + 2] = -(py[i] * k + info.origin[1])
    normal[i * 4] = signed(nx[i])
    normal[i * 4 + 1] = signed(nz[i])
    normal[i * 4 + 2] = -signed(ny[i])
    uv[i * 2] = tu[i] / 32767
    uv[i * 2 + 1] = 1 - tv[i] / 32767
    ao[i * 4] = outer[i]
    ao[i * 4 + 1] = inner[i]
  }
  const g = new T.BufferGeometry()
  g.setAttribute("position", new T.BufferAttribute(position, 3))
  g.setAttribute("normal", new T.BufferAttribute(normal, 4, true))
  g.setAttribute("uv", new T.BufferAttribute(uv, 2))
  g.setAttribute("ao", new T.BufferAttribute(ao, 4, true))
  g.setIndex(new T.BufferAttribute(new Uint16Array(index), 1))
  g.computeBoundingSphere()
  return g
}

async function loadTexture(file: string, repeat: boolean): Promise<T.Texture> {
  const t = await new T.TextureLoader().loadAsync(`${FILES}/${file}`)
  t.colorSpace = T.NoColorSpace
  t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping
  t.anisotropy = 8
  return t
}

/** Kain: jahitan dan rajutan dari tekstur, bayangan lipatan dari titik, bagian dalam lebih pucat. */
function clothMaterial(detail: T.Texture, knit: T.Texture, repeat: string, look: T.MeshStandardMaterialParameters) {
  const m = new T.MeshStandardMaterial({ normalMap: detail, metalness: 0, side: T.DoubleSide, shadowSide: T.DoubleSide, ...look })
  m.customProgramCacheKey = () => `kain-${repeat}`
  m.onBeforeCompile = s => {
    s.uniforms.knit = { value: knit }
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 ao;varying vec2 vAo;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAo=ao.xy;")
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D knit;varying vec2 vAo;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec4 dtl=texture2D(normalMap,vNormalMapUv);
        vec3 kn=texture2D(knit,vNormalMapUv*${repeat}).rgb;
        if(!gl_FrontFacing)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.73,.74),.62);
        diffuseColor.rgb*=mix(1.,kn.b,.5)*mix(1.,dtl.b,.9);`)
      .replace("#include <normal_fragment_maps>", `
        vec3 mapN=normalize(vec3((dtl.rg*2.-1.)+(kn.rg*2.-1.)*.75,1.));
        normal=normalize(tbn*mapN);`)
      .replace("#include <aomap_fragment>", `
        float occ=pow(gl_FrontFacing?vAo.x:vAo.y,1.35);
        reflectedLight.indirectDiffuse*=occ;
        reflectedLight.indirectSpecular*=occ;
        reflectedLight.directDiffuse*=mix(.45,1.,occ);
        reflectedLight.directSpecular*=occ;`)
  }
  return m
}

function softboxes(renderer: T.WebGLRenderer) {
  const room = new T.Scene()
  room.background = new T.Color(0.2, 0.2, 0.2)
  const box = (x: number, y: number, z: number, w: number, h: number, power: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(power, power, power), side: T.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    room.add(m)
  }
  box(-2.3, 1.1, 1.5, 0.9, 0.9, 9)
  box(2.2, 0.05, 2.2, 1.6, 1.6, 1.5)
  box(-1.9, 0.5, -1.5, 0.5, 1.6, 7)
  box(1.9, 0.6, -1.4, 0.5, 1.6, 8.5)
  box(0, 1.75, -0.2, 1.2, 1.2, 2.6)
  const pmrem = new T.PMREMGenerator(renderer)
  const target = pmrem.fromScene(room, 0.02, 0.1, 20)
  pmrem.dispose()
  room.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose() } })
  return target
}

export async function createViewer(host: HTMLElement, options: {
  signal: AbortSignal
  /** Tolak peramban yang menggambar 3D tanpa kartu grafis. */
  strict: boolean
  onLost: () => void
  onTurn: (back: boolean) => void
}): Promise<Viewer3d> {
  const { signal, strict, onLost, onTurn } = options
  const canvas = document.createElement("canvas")
  const renderer = new T.WebGLRenderer({
    canvas, antialias: true, alpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: strict,
  })
  const trash: Array<{ dispose(): void }> = [renderer]
  let frameId = 0
  let alive = true
  let observer: ResizeObserver | null = null
  const lost = (e: Event) => { e.preventDefault(); if (alive) onLost() }
  const dispose = () => {
    if (!alive) return
    alive = false
    cancelAnimationFrame(frameId)
    observer?.disconnect()
    canvas.removeEventListener("webglcontextlost", lost)
    for (const t of trash.reverse()) t.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
  canvas.addEventListener("webglcontextlost", lost)

  try {
    renderer.toneMapping = T.NeutralToneMapping
    renderer.toneMappingExposure = 1.14
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 10)
    const environment = softboxes(renderer)
    trash.push(environment)
    scene.environment = environment.texture
    scene.environmentIntensity = 0.92
    const key = new T.DirectionalLight(0xffffff, 1.75)
    key.position.set(-2.3, 1.15, 1.5)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 1, far: 5 })
    key.shadow.bias = -0.0006
    key.shadow.normalBias = 0.006
    key.shadow.radius = 5
    trash.push(key)
    const rim = new T.DirectionalLight(0xffffff, 0.55)
    rim.position.set(1.9, 0.6, -1.4)
    scene.add(key, rim)

    const [jerseyMesh, shortsMesh, detail, shortsDetail, knit] = await Promise.all([
      loadMesh(JERSEY, signal), loadMesh(SHORTS, signal),
      loadTexture(JERSEY.detail, false), loadTexture(SHORTS.detail, false), loadTexture("rajut-v1.webp", true),
    ])
    trash.push(jerseyMesh, shortsMesh, detail, shortsDetail, knit)
    signal.throwIfAborted()

    const atlas = document.createElement("canvas")
    atlas.width = atlas.height = Math.min(window.innerWidth, window.innerHeight) < 600 ? 1536 : 2048
    const map = new T.CanvasTexture(atlas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    const jerseyLook = clothMaterial(detail, knit, JERSEY.knit, { map, roughness: 0.56 })
    const shortsLook = clothMaterial(shortsDetail, knit, SHORTS.knit, { color: 0x5b6068, roughness: 0.62 })
    trash.push(map, jerseyLook, shortsLook)
    const jersey = new T.Mesh(jerseyMesh, jerseyLook)
    const shorts = new T.Mesh(shortsMesh, shortsLook)
    const group = new T.Group()
    for (const m of [jersey, shorts]) { m.castShadow = m.receiveShadow = true; group.add(m) }
    scene.add(group)

    let turn = 0, tilt = 0, speed = 0, target: number | null = null
    let distance = 2.4, middle = 0, reported = false
    let art: { input: RenderInput; selected: string | null } | null = null
    let stale = false

    const render = () => {
      group.rotation.y = turn
      camera.position.set(0, middle + Math.sin(tilt) * distance + 0.01, Math.cos(tilt) * distance)
      camera.lookAt(0, middle, 0)
      renderer.render(scene, camera)
    }
    const isBack = () => Math.cos(turn) < 0
    const tick = () => {
      frameId = 0
      if (!alive) return
      if (stale && art) {
        stale = false
        drawAtlas(atlas, art.input, art.selected)
        map.needsUpdate = true
      }
      let moving = false
      if (target !== null) {
        const d = target - turn
        turn = Math.abs(d) < 0.01 ? target : turn + d * 0.16
        tilt *= 0.84
        if (turn === target) { target = null; tilt = 0 } else moving = true
      } else if (Math.abs(speed) > 0.0015) {
        turn += speed
        speed *= 0.93
        moving = true
      } else speed = 0
      render()
      if (target === null && isBack() !== reported) { reported = isBack(); onTurn(reported) }
      if (moving) invalidate()
    }
    const invalidate = () => { if (!frameId && alive) frameId = requestAnimationFrame(tick) }

    const fit = () => {
      const w = host.clientWidth, h = host.clientHeight
      if (!w || !h) return
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      const t = Math.tan((FOV * Math.PI) / 360)
      const tall = shorts.visible ? 1.05 : 0.73
      middle = shorts.visible ? -0.14 : 0
      distance = 0.16 + Math.max((tall * 1.03) / 2 / t, (0.67 * 1.12) / 2 / t / camera.aspect)
      camera.updateProjectionMatrix()
      invalidate()
    }
    host.appendChild(canvas)
    fit()
    observer = new ResizeObserver(fit)
    observer.observe(host)

    const ray = new T.Raycaster()
    return {
      canvas, isBack, dispose,
      paint(input, selected = null) { art = { input, selected }; stale = true; invalidate() },
      face(back, animate) {
        speed = 0
        const base = back ? Math.PI : 0
        const goal = base + Math.round((turn - base) / (2 * Math.PI)) * 2 * Math.PI
        reported = back
        if (animate) target = goal
        else { turn = goal; tilt = 0; target = null }
        invalidate()
      },
      rotate(dx, dy) {
        target = null
        speed = 0
        turn += dx * 0.009
        tilt = Math.max(-0.25, Math.min(0.5, tilt + dy * 0.004))
        invalidate()
      },
      release(v) { speed = Math.max(-0.12, Math.min(0.12, v * 0.009)); invalidate() },
      shorts(show) { if (shorts.visible !== show) { shorts.visible = show; fit() } },
      pick(clientX, clientY) {
        const r = canvas.getBoundingClientRect()
        const p = new T.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2)
        group.updateMatrixWorld()
        ray.setFromCamera(p, camera)
        const hit = ray.intersectObject(jersey, false)[0]
        // Bagian dalam kerah juga terkena; hanya sisi luar yang bisa disentuh.
        if (!hit?.uv || !hit.face || hit.face.normal.clone().transformDirection(jersey.matrixWorld).dot(ray.ray.direction) > 0) return null
        return uvToArt(hit.uv.x, hit.uv.y)
      },
      measure() {
        const gl = renderer.getContext()
        const pixel = new Uint8Array(4)
        const once = () => {
          const t = performance.now()
          render()
          // Membaca satu piksel memaksa kartu grafis menyelesaikan gambarnya.
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
          return performance.now() - t
        }
        if (stale && art) { stale = false; drawAtlas(atlas, art.input, art.selected); map.needsUpdate = true }
        once()
        once()
        const frames: number[] = []
        while (frames.length < 7) {
          frames.push(once())
          if (frames.length === 4 && isSlow(frames)) break
        }
        return frames
      },
    }
  } catch (e) {
    dispose()
    throw e
  }
}
