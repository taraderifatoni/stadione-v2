// Stadione Merch — real 3D kit viewer: a neutral headless mannequin wearing a jersey and shorts.
//
// Model: public/merch/kit-man.glb, built offline (tools/merch-3d/) from the MakeHuman base mesh (CC0 1.0,
// explicitly free for commercial use) with garments shaped over the body (clearance-fitted, folds, hem and
// collar trims). The mannequin is cut at the neck, as in a shop window. No real person's likeness.
// The jersey fabric texture is the same print layout as the 2D Studio preview (drawKit(..., flat)),
// wrapped around the body, so colours, motif, logo, name and number follow the Studio design.
import * as THREE from "three"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { drawKit, type KitSpec } from "./svg"

export type Bottom = "shorts" | "jogger" | "none"
export type Outer = "none" | "hoodie" | "jacket"
const TAU = Math.PI * 2
void TAU

// ---- Fabric texture helpers --------------------------------------------------------------------
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image()
    im.onload = () => res(im)
    im.onerror = () => rej(new Error("kit texture"))
    im.src = src
  })
}

async function toDataUri(src: string): Promise<string | undefined> {
  if (src.startsWith("data:")) return src
  try {
    const r = await fetch(src, { credentials: "same-origin" })
    if (!r.ok) return undefined
    const b = await r.blob()
    return await new Promise<string>((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(String(fr.result))
      fr.onerror = () => rej(fr.error)
      fr.readAsDataURL(b)
    })
  } catch {
    return undefined
  }
}

async function flatImage(spec: KitSpec, back: boolean, px: number): Promise<HTMLImageElement> {
  const svg = drawKit(spec, back, 0, true).replace('width="400" height="410"', `width="${px}" height="${Math.round((px * 410) / 400)}"`)
  return loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg))
}

const SVG_CROP = { x0: 88, x1: 312, y0: 40, y1: 372 }

async function torsoTexture(spec: KitSpec, low: boolean): Promise<THREE.CanvasTexture> {
  const W = low ? 1024 : 2048
  const H = W / 2
  const px = low ? 800 : 1600
  const scale = px / 400
  const [front, back] = await Promise.all([flatImage(spec, false, px), flatImage(spec, true, px)])
  const cv = document.createElement("canvas")
  cv.width = W
  cv.height = H
  const g = cv.getContext("2d")!
  const sw = (SVG_CROP.x1 - SVG_CROP.x0) * scale
  const sh = (SVG_CROP.y1 - SVG_CROP.y0) * scale
  g.drawImage(front, SVG_CROP.x0 * scale, SVG_CROP.y0 * scale, sw, sh, 0, 0, W / 2, H)
  g.drawImage(back, SVG_CROP.x0 * scale, SVG_CROP.y0 * scale, sw, sh, W / 2, 0, W / 2, H)
  const c = spec.colors?.[2] || "#ffffff"
  g.fillStyle = c
  g.fillRect(0, H - H * 0.012, W, H * 0.012)
  return finishTexture(cv)
}

function finishTexture(cv: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.RepeatWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  t.flipY = false
  return t
}

async function frontPrint(spec: KitSpec, low: boolean): Promise<THREE.CanvasTexture> {
  const px = low ? 512 : 1024
  const im = await flatImage(spec, false, px)
  const cv = document.createElement("canvas")
  cv.width = px
  cv.height = Math.round((px * 410) / 400)
  cv.getContext("2d")!.drawImage(im, 0, 0, cv.width, cv.height)
  const t = finishTexture(cv)
  t.flipY = false
  return t
}

function bottomTexture(colors: string[]): THREE.CanvasTexture {
  const [a, b, c] = colors
  const cv = document.createElement("canvas")
  cv.width = 512
  cv.height = 256
  const g = cv.getContext("2d")!
  g.fillStyle = a
  g.fillRect(0, 0, 512, 256)
  g.fillStyle = c
  g.fillRect(512 * 0.5 - 16, 0, 32, 256)
  g.fillStyle = b
  g.fillRect(512 * 0.5 - 24, 0, 6, 256)
  g.fillRect(512 * 0.5 + 18, 0, 6, 256)
  g.fillStyle = c
  g.fillRect(0, 256 - 16, 512, 16)
  return finishTexture(cv)
}

function weaveBump(): THREE.CanvasTexture {
  const cv = document.createElement("canvas")
  cv.width = 32
  cv.height = 32
  const g = cv.getContext("2d")!
  g.fillStyle = "#808080"
  g.fillRect(0, 0, 32, 32)
  g.fillStyle = "#b0b0b0"
  for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < 32; x += 4) g.fillRect(x, y, 2, 2)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(70, 70)
  return t
}

function contactShadow(): THREE.Mesh {
  const cv = document.createElement("canvas")
  cv.width = cv.height = 128
  const g = cv.getContext("2d")!
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64)
  gr.addColorStop(0, "rgba(0,0,0,.42)")
  gr.addColorStop(0.55, "rgba(0,0,0,.14)")
  gr.addColorStop(1, "rgba(0,0,0,0)")
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }),
  )
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.002
  return m
}


let glbCache: Promise<THREE.Group> | null = null
const loadKitGlb = () => (glbCache ??= new GLTFLoader().loadAsync("/merch/kit-man.glb").then(g => g.scene))

const hasSleeves = (s: KitSpec) => !(s.product === "Basket" || (s.product === "Lari" && s.sleeve === "Singlet"))

export interface KitScene {
  setSpec(spec: KitSpec, bottom: Bottom, outer?: Outer): Promise<void>
  setAngle(deg: number): void
  getAngle(): number
  render(): void
  resize(): void
  dispose(): void
  canvas: HTMLCanvasElement
}

export async function createKitScene(host: HTMLElement, spec: KitSpec, bottom: Bottom, opts: { lowPower?: boolean } = {}): Promise<KitScene> {
  const lowPower = !!opts.lowPower
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.setClearColor(0x000000, 0)
  const canvas = renderer.domElement
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y"
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = env
  scene.environmentIntensity = 0.7
  const key = new THREE.DirectionalLight(0xffffff, 2.3)
  key.position.set(-2.2, 3.4, 3.2)
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5)
  fill.position.set(3, 1.2, 1.5)
  const rim = new THREE.DirectionalLight(0xffffff, 1.3)
  rim.position.set(0.5, 2.6, -3.5)
  scene.add(key, fill, rim)

  const camera = new THREE.PerspectiveCamera(23, 1, 0.1, 30)
  const stage = new THREE.Group()
  scene.add(stage)
  stage.add(contactShadow())
  const rig = new THREE.Group()
  stage.add(rig)

  // Display plinth.
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.36, 0.03, 64),
    new THREE.MeshStandardMaterial({ color: "#e4e1dc", roughness: 0.6 }),
  )
  base.position.y = -0.015
  stage.add(base)

  const source = await loadKitGlb()
  const model = source.clone(true)
  model.traverse(o => {
    const m = o as THREE.Mesh
    if (m.isMesh) m.material = (m.material as THREE.Material).clone()
  })
  rig.add(model)
  const part = (name: string) => model.getObjectByName(name) as THREE.Mesh | undefined
  const bump = weaveBump()
  const owned: THREE.Texture[] = []

  const style = (mesh: THREE.Mesh | undefined, mat: THREE.MeshStandardMaterial) => {
    if (!mesh) return
    ;(mesh.material as THREE.Material).dispose()
    mesh.material = mat
  }
  const cloth = (p: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0, bumpMap: bump, bumpScale: 0.3, side: THREE.DoubleSide, ...p })

  style(part("body"), new THREE.MeshStandardMaterial({ color: "#d9d4cd", roughness: 0.55, metalness: 0.02 }))

  // ---- procedural extras: hood, blank head with cap, tote bag
  const skinMat = new THREE.MeshStandardMaterial({ color: "#d9d4cd", roughness: 0.55, metalness: 0.02 })
  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(1, 40, 28, Math.PI, Math.PI, 0, Math.PI * 0.86),
    new THREE.MeshStandardMaterial({ roughness: 0.86, side: THREE.DoubleSide, bumpMap: bump, bumpScale: 0.3 }),
  )
  hood.scale.set(0.115, 0.075, 0.075)
  hood.rotation.x = 1.15
  hood.position.set(0, 1.47, -0.1)
  rig.add(hood)
  const headGrp = new THREE.Group()
  const headGeo = new THREE.SphereGeometry(1, 48, 36)
  const hp = headGeo.getAttribute("position")
  for (let i = 0; i < hp.count; i++) {
    const yy = hp.getY(i)
    const t = 1 - 0.2 * Math.min(1, Math.max(0, (0.1 - yy) / 1.1))
    hp.setXYZ(i, hp.getX(i) * 0.078 * t, yy * 0.1, hp.getZ(i) * 0.095 * t)
  }
  headGeo.computeVertexNormals()
  const headMesh = new THREE.Mesh(headGeo, skinMat)
  headMesh.position.set(0, 1.69, 0.01)
  const neckStub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.056, 0.14, 28), skinMat)
  neckStub.position.set(0, 1.56, 0.0)
  headGrp.add(headMesh, neckStub)
  const capDome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }))
  capDome.scale.set(0.088, 0.1, 0.104)
  capDome.position.set(0, 1.725, 0.008)
  const capBrim = new THREE.Mesh(new THREE.CircleGeometry(1, 40, 0, Math.PI), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }))
  capBrim.scale.set(0.09, 0.115, 1)
  capBrim.rotation.set(-Math.PI / 2 + 0.22, 0, Math.PI)
  capBrim.position.set(0, 1.735, 0.085)
  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 12), new THREE.MeshStandardMaterial({ roughness: 0.7 }))
  capButton.position.set(0, 1.826, 0.008)
  headGrp.add(capDome, capBrim, capButton)
  rig.add(headGrp)
  const shoeMat = new THREE.MeshStandardMaterial({ color: "#141414", roughness: 0.6, metalness: 0.05 })
  const shoes = new THREE.Group()
  const shoeGeo = new THREE.SphereGeometry(1, 48, 32)
  const sp = shoeGeo.getAttribute("position")
  const pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e)
  for (let i = 0; i < sp.count; i++) {
    const yy0 = sp.getY(i), x = pw(sp.getX(i), 0.5), y = pw(yy0, yy0 < 0 ? 0.25 : 0.6), z = sp.getZ(i)
    const toe = Math.max(0, z)
    const heel = Math.max(0, -z)
    // sneaker: slim toe box that slopes down, snug heel that rises to the ankle
    const w = 0.059 * (1 - 0.34 * toe * toe) * (1 - 0.12 * heel)
    const top = y > 0 ? y * (0.075 - 0.045 * toe * toe + 0.02 * heel) : y * 0.054
    sp.setXYZ(i, x * w, top + 0.052, pw(z, 0.7) * 0.142)
  }
  shoeGeo.computeVertexNormals()
  ;[1, -1].forEach(sd => {
    const sh = new THREE.Mesh(shoeGeo, shoeMat)
    sh.position.set(sd * 0.127, -0.002, 0.072)
    sh.rotation.y = sd * -0.08
    shoes.add(sh)
  })
  rig.add(shoes)
  const toteGrp = new THREE.Group()
  const toteBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.44, 0.13), new THREE.MeshStandardMaterial({ roughness: 0.9, bumpMap: bump, bumpScale: 0.3 }))
  toteBody.position.y = 0.22
  const handleMat = new THREE.MeshStandardMaterial({ roughness: 0.8 })
  const handles = [0.045, -0.045].map(z => {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.011, 10, 32, Math.PI), handleMat)
    h.position.set(0, 0.44, z)
    return h
  })
  toteGrp.add(toteBody, ...handles)
  rig.add(toteGrp)
  const hoodMat = hood.material as THREE.MeshStandardMaterial
  type Frame = { needH: number; needW: number; look: number }
  let frame: Frame = { needH: 1.78, needW: 0.85, look: 0.8 }
  let item: "kit" | "cap" | "tote" = "kit"

  const setSpec = async (next: KitSpec, b: Bottom, outer: Outer = "none") => {
    const logo = next.logo ? await toDataUri(next.logo) : undefined
    const resolved: KitSpec = { ...next, logo }
    const colors = resolved.colors?.length === 3 ? resolved.colors : ["#14224d", "#4893ff", "#ffffff"]
    const [torso, front] = await Promise.all([torsoTexture(resolved, lowPower), frontPrint(resolved, lowPower)])
    const shortsTex = bottomTexture(colors)
    owned.splice(0).forEach(t => t.dispose())
    owned.push(torso, front, shortsTex)
    style(part("jersey"), cloth({ map: torso }))
    style(part("sleeve"), cloth({ map: front }))
    style(part("shorts"), cloth({ map: shortsTex }))
    const trim = () => new THREE.MeshStandardMaterial({ color: colors[2], roughness: 0.8 })
    style(part("trim_a"), trim())
    style(part("trim_b"), trim())
    style(part("trim_c"), trim())
    style(part("trim_d"), trim())
    style(part("trim_e"), trim())
    style(part("sleeve_long"), cloth({ map: front }))
    style(part("jogger"), cloth({ map: shortsTex }))
    const sleeves = hasSleeves(resolved)
    const long = sleeves && (resolved.sleeve === "Panjang" || resolved.product === "Hoodie")
    ;["sleeve", "trim_c"].forEach(n => { const m = part(n); if (m) m.visible = sleeves && !long })
    ;["sleeve_long", "trim_e"].forEach(n => { const m = part(n); if (m) m.visible = long })
    ;["shorts", "trim_b"].forEach(n => { const m = part(n); if (m) m.visible = b === "shorts" })
    ;["jogger", "trim_d"].forEach(n => { const m = part(n); if (m) m.visible = b === "jogger" })
    const out = resolved.product === "Hoodie" && outer === "none" ? "hoodie" : outer
    hood.visible = out === "hoodie"
    hoodMat.color.set(colors[0])
    const zip = part("zip")
    if (zip) { zip.visible = out === "jacket"; style(zip, trim()) }
    if (out !== "none") {
      ;["sleeve", "trim_c"].forEach(n => { const m = part(n); if (m) m.visible = false })
      ;["sleeve_long", "trim_e"].forEach(n => { const m = part(n); if (m) m.visible = sleeves })
    }
    // item views: cap on a blank head, tote bag on the plinth
    item = resolved.product === "Topi" ? "cap" : resolved.product === "Tote bag" ? "tote" : "kit"
    model.visible = item === "kit"
    shoes.visible = item === "kit"
    headGrp.visible = item === "cap"
    toteGrp.visible = item === "tote"
    if (item === "cap") {
      ;(capDome.material as THREE.MeshStandardMaterial).color.set(colors[0])
      ;(capBrim.material as THREE.MeshStandardMaterial).color.set(colors[1])
      ;(capButton.material as THREE.MeshStandardMaterial).color.set(colors[2])
      frame = { needH: 0.5, needW: 0.34, look: 1.69 }
    } else if (item === "tote") {
      const m = toteBody.material as THREE.MeshStandardMaterial
      m.map = front
      m.color.set("#ffffff")
      m.needsUpdate = true
      handleMat.color.set(colors[2])
      frame = { needH: 0.85, needW: 0.75, look: 0.25 }
    } else frame = { needH: 1.78, needW: 0.85, look: 0.8 }
    resize()
  }

  const resize = () => {
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const vFov = (camera.fov * Math.PI) / 180
    const { needH, needW } = frame
    const distH = needH / 2 / Math.tan(vFov / 2)
    const distW = needW / 2 / (Math.tan(vFov / 2) * camera.aspect)
    const dist = Math.max(distH, distW)
    camera.position.set(0, frame.look + 0.15 + dist * 0.04, dist)
    camera.lookAt(0, frame.look, 0)
    camera.updateProjectionMatrix()
  }
  await setSpec(spec, bottom)

  return {
    canvas,
    setSpec,
    setAngle: deg => { rig.rotation.y = (deg * Math.PI) / 180 },
    getAngle: () => (rig.rotation.y * 180) / Math.PI,
    render: () => renderer.render(scene, camera),
    resize,
    dispose: () => {
      owned.forEach(t => t.dispose())
      scene.traverse(o => {
        const m = o as THREE.Mesh
        if (m.isMesh && m.geometry && !source.getObjectByName(m.name)) m.geometry.dispose()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach(x => x.dispose())
        else mat?.dispose?.()
      })
      bump.dispose()
      env.dispose()
      pmrem.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
