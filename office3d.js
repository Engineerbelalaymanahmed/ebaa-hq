/* BELAL AUTOMATION LAB v1 - 3D virtual HQ (Three.js, vendored locally)
   The scene is a view over real data: positions, names and statuses come from the store.
   Nothing animates as fake activity; the only motion is idle bob for agents whose
   recorded status is "working" and a slow ring for agents waiting for review. */

const ZONE_ORDER = [
  'reception', 'strategy', 'research', 'cyber', 'creative', 'marketing',
  'analytics', 'meeting', 'control', 'knowledge', 'workspace', 'executive'
];

const ZONE_COLORS = {
  reception: 0x2b4c8c, strategy: 0x3f6fd8, research: 0x2f9e8f, cyber: 0x7d4fd8,
  creative: 0xc2456b, marketing: 0xd08a2c, analytics: 0x4a9c3d, meeting: 0x5c86e6,
  control: 0x5c1a2b, knowledge: 0x8a7a4a, workspace: 0x3d6b8c, executive: 0x6b4a2b
};

const STATUS_COLORS = {
  available: 0x63c05a, assigned: 0x5c86e6, working: 0x3f6fd8,
  waiting_review: 0xe6c25a, blocked: 0xc2454b, completed: 0x4a9c3d, offline: 0x6b7788
};

export class Office3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = opts;
    this.THREE = window.THREE;
    this.agents = [];
    this.zoneMeshes = [];
    this.agentNodes = new Map();
    this.raf = null;
    this.clock = null;
    this.visible = true;
    this.disposed = false;
    this.azimuth = -0.35;
    this.polar = 1.02;
    this.distance = 34;
    this.target = new this.THREE.Vector3(0, 2, 0);
    this.dragging = false;
    this.moved = 0;
    this.pointers = new Map();
  }

  init(agents, depts) {
    const THREE = this.THREE;
    if (!THREE) throw new Error('محرك العرض ثلاثي الأبعاد لم يُحمّل');
    this.depts = depts;
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: window.innerWidth > 760,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x0a1220, 1);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0a1220, 42, 78);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 200);
    this.camera = camera;

    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x101a26, 0.85));
    const dir = new THREE.DirectionalLight(0xfff2d0, 1.15);
    dir.position.set(18, 28, 14);
    scene.add(dir);
    const fill = new THREE.DirectionalLight(0x6a86ff, 0.5);
    fill.position.set(-16, 14, -18);
    scene.add(fill);

    this.buildFloor();
    this.buildZones();
    this.buildCore();
    this.setAgents(agents);
    this.bindEvents();
    this.resize();
    this.clock = new THREE.Clock();
    this.loop();
    return this;
  }

  buildFloor() {
    const THREE = this.THREE;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(64, 52),
      new THREE.MeshStandardMaterial({ color: 0x101a2a, roughness: 0.92, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(64, 32, 0x1e3350, 0x16263c);
    grid.position.y = 0.01;
    this.scene.add(grid);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.6, 64),
      new THREE.MeshBasicMaterial({ color: 0x2b4c8c, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    this.scene.add(ring);
  }

  zonePosition(i, total) {
    const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.cos(angle) * 17, z: Math.sin(angle) * 13.5, angle };
  }

  buildZones() {
    const THREE = this.THREE;
    ZONE_ORDER.forEach((id, i) => {
      const dept = (this.depts || []).find(d => d.id === id) || { ar: id, en: id };
      const { x, z, angle } = this.zonePosition(i, ZONE_ORDER.length);
      const color = ZONE_COLORS[id] || 0x2b4c8c;
      const group = new THREE.Group();
      group.position.set(x, 0, z);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(3.1, 3.1, 0.18, 40),
        new THREE.MeshStandardMaterial({ color: 0x16243a, roughness: 0.8 })
      );
      pad.position.y = 0.09;
      pad.userData.deptId = id;
      group.add(pad);

      const accent = new THREE.Mesh(
        new THREE.TorusGeometry(2.55, 0.07, 8, 44),
        new THREE.MeshBasicMaterial({ color })
      );
      accent.rotation.x = -Math.PI / 2;
      accent.position.y = 0.2;
      accent.userData.deptId = id;
      group.add(accent);

      const desk = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.12, 1.15),
        new THREE.MeshStandardMaterial({ color: 0x1d2c44, roughness: 0.7 })
      );
      desk.position.set(0, 0.72, 0.35);
      desk.userData.deptId = id;
      group.add(desk);
      for (const dx of [-1.05, 1.05]) {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.72, 0.1),
          new THREE.MeshStandardMaterial({ color: 0x243349 })
        );
        leg.position.set(dx, 0.36, 0.35);
        leg.userData.deptId = id;
        group.add(leg);
      }
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.5, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x0e1a2c, emissive: color, emissiveIntensity: 0.25 })
      );
      screen.position.set(0, 1.12, 0.05);
      screen.rotation.x = -0.12;
      screen.userData.deptId = id;
      group.add(screen);

      const label = this.makeLabel(dept.ar, color);
      label.position.set(0, 3.5, 0);
      group.add(label);

      group.lookAt(new THREE.Vector3(0, group.position.y, 0));
      this.scene.add(group);
      this.zoneMeshes.push({ id, group, pad, label, angle });
    });
  }

  buildCore() {
    const THREE = this.THREE;
    const core = new THREE.Group();
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.7, 0.5, 48),
      new THREE.MeshStandardMaterial({ color: 0x1b2a42, roughness: 0.55, metalness: 0.35 })
    );
    dais.position.y = 0.25;
    dais.userData.deptId = 'executive';
    core.add(dais);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.05, 8, 60),
      new THREE.MeshBasicMaterial({ color: 0xe6c25a, transparent: true, opacity: 0.85 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.55;
    core.add(halo);
    this.coreHalo = halo;

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 2.6, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x2b4c8c, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    pillar.position.y = 1.7;
    core.add(pillar);
    this.scene.add(core);
    this.coreGroup = core;
  }

  makeLabel(text, color = 0x9fb4d0, scale = 1) {
    const THREE = this.THREE;
    const pad = 24;
    const fontSize = 52;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = `700 ${fontSize}px "Tajawal","Segoe UI",system-ui,sans-serif`;
    const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
    canvas.width = Math.max(128, w);
    canvas.height = 112;
    const c = canvas.getContext('2d');
    c.direction = 'rtl';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(10,18,30,0.72)';
    const r = 18;
    const W = canvas.width, H = canvas.height;
    c.beginPath();
    c.moveTo(r, 0); c.lineTo(W - r, 0); c.quadraticCurveTo(W, 0, W, r);
    c.lineTo(W, H - r); c.quadraticCurveTo(W, H, W - r, H);
    c.lineTo(r, H); c.quadraticCurveTo(0, H, 0, H - r);
    c.lineTo(0, r); c.quadraticCurveTo(0, 0, r, 0); c.closePath(); c.fill();
    c.fillStyle = '#e9eef7';
    c.font = `700 ${fontSize}px "Tajawal","Segoe UI",system-ui,sans-serif`;
    c.fillText(text, W / 2, H / 2 + 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    const k = 0.0125 * scale;
    sprite.scale.set(W * k, H * k, 1);
    return sprite;
  }

  makeCharacter(agent) {
    const THREE = this.THREE;
    const g = new THREE.Group();
    const color = new THREE.Color(agent.color || '#3f6fd8');
    const isCore = !!agent.isCore;

    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xd8b08a, roughness: 0.8 });

    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.85, 16), new THREE.MeshStandardMaterial({ color: 0x1b2739, roughness: 0.9 }));
    legs.position.y = 0.43;
    g.add(legs);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.55, 6, 14), bodyMat);
    torso.position.y = 1.28;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), skin);
    head.position.y = 1.95;
    g.add(head);

    if (isCore) {
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 24), new THREE.MeshBasicMaterial({ color: 0xe6c25a }));
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 2.16;
      g.add(crown);
    }

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.05, 8, 30),
      new THREE.MeshBasicMaterial({ color: STATUS_COLORS[agent.status] || 0x63c05a, transparent: true, opacity: 0.95 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);
    g.userData.ring = ring;

    const label = this.makeLabel(agent.ar || agent.name, 0xffffff, isCore ? 1.15 : 0.92);
    label.position.y = isCore ? 2.95 : 2.55;
    g.add(label);

    g.userData.agentId = agent.id;
    g.traverse(o => { if (o.isMesh) o.userData.agentId = agent.id; });
    return g;
  }

  setAgents(agents) {
    const THREE = this.THREE;
    this.agents = agents || [];
    for (const [id, node] of this.agentNodes) {
      this.scene.remove(node.group);
      node.group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
      this.agentNodes.delete(id);
    }
    const roles = this.agents.filter(a => !a.isCore);
    const core = this.agents.find(a => a.isCore);
    roles.forEach((agent, i) => {
      const zoneIdx = ZONE_ORDER.indexOf(agent.dept);
      const zone = this.zoneMeshes.find(z => z.id === (zoneIdx >= 0 ? ZONE_ORDER[zoneIdx] : 'workspace'));
      const group = this.makeCharacter(agent);
      const base = zone ? zone.group.position : new THREE.Vector3(0, 0, 0);
      const offset = zone ? new THREE.Vector3(base.x * 0.22, 0, base.z * 0.22) : new THREE.Vector3(0, 0, 0);
      group.position.set(base.x - offset.x, 0.18, base.z - offset.z + 1.9);
      group.rotation.y = Math.atan2(-group.position.x, -group.position.z);
      this.scene.add(group);
      this.agentNodes.set(agent.id, { group, agent, baseY: group.position.y, phase: i * 1.7 });
    });
    if (core) {
      const group = this.makeCharacter(core);
      group.position.set(0, 0.62, 0);
      group.scale.setScalar(1.18);
      this.scene.add(group);
      this.agentNodes.set(core.id, { group, agent: core, baseY: group.position.y, phase: 0 });
    }
  }

  updateAgent(agent) {
    const node = this.agentNodes.get(agent.id);
    if (!node) return;
    node.agent = agent;
    if (node.group.userData.ring) {
      node.group.userData.ring.material.color.setHex(STATUS_COLORS[agent.status] || 0x6b7788);
    }
  }

  focusZone(deptId) {
    const zone = this.zoneMeshes.find(z => z.id === deptId);
    if (!zone) return;
    this.target.set(zone.group.position.x * 0.55, 1.6, zone.group.position.z * 0.55);
    this.distance = 22;
  }

  resetView() {
    this.target.set(0, 2, 0);
    this.azimuth = -0.35; this.polar = 1.02; this.distance = 34;
  }

  bindEvents() {
    const canvas = this.canvas;
    this.onPointerDown = (e) => {
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.dragging = true; this.moved = 0;
        this.last = { x: e.clientX, y: e.clientY };
      }
    };
    this.onPointerMove = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchStart) {
          const delta = (this.pinchStart - d) * 0.06;
          this.distance = Math.min(58, Math.max(11, this.distance + delta));
        }
        this.pinchStart = d;
        return;
      }
      if (!this.dragging || !this.last) return;
      const dx = e.clientX - this.last.x;
      const dy = e.clientY - this.last.y;
      this.moved += Math.abs(dx) + Math.abs(dy);
      this.azimuth -= dx * 0.006;
      this.polar = Math.min(1.42, Math.max(0.42, this.polar - dy * 0.004));
      this.last = { x: e.clientX, y: e.clientY };
    };
    this.onPointerUp = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchStart = null;
      const wasDrag = this.moved > 8;
      this.dragging = false;
      if (!wasDrag) this.pick(e);
    };
    this.onWheel = (e) => {
      e.preventDefault();
      this.distance = Math.min(58, Math.max(11, this.distance + Math.sign(e.deltaY) * 2.2));
    };
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement || canvas);

    this.onVisibility = () => {
      this.visible = !document.hidden;
      if (this.visible && !this.raf) this.loop();
    };
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  pick(e) {
    const THREE = this.THREE;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const targets = [];
    for (const { group } of this.agentNodes.values()) group.traverse(o => { if (o.isMesh || o.isSprite) targets.push(o); });
    for (const z of this.zoneMeshes) targets.push(z.pad);
    const hits = ray.intersectObjects(targets, false);
    if (!hits.length) return;
    const hit = hits[0].object;
    if (hit.userData.agentId) {
      this.opts.onAgent && this.opts.onAgent(hit.userData.agentId);
    } else if (hit.userData.deptId) {
      this.opts.onZone && this.opts.onZone(hit.userData.deptId);
    }
  }

  resize() {
    if (!this.renderer) return;
    const parent = this.canvas.parentElement;
    const w = (parent ? parent.clientWidth : this.canvas.clientWidth) || 600;
    const h = this.canvas.clientHeight || 420;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  loop() {
    const THREE = this.THREE;
    if (this.disposed) return;
    this.raf = requestAnimationFrame(() => this.loop());
    if (!this.visible || document.hidden) return;
    const t = this.clock ? this.clock.getElapsedTime() : 0;

    const sinP = Math.sin(this.polar), cosP = Math.cos(this.polar);
    this.camera.position.set(
      this.target.x + this.distance * sinP * Math.sin(this.azimuth),
      this.target.y + this.distance * cosP,
      this.target.z + this.distance * sinP * Math.cos(this.azimuth)
    );
    this.camera.lookAt(this.target);

    if (this.coreHalo) this.coreHalo.rotation.z = t * 0.35;

    for (const { group, agent, baseY, phase } of this.agentNodes.values()) {
      const st = agent.status;
      if (st === 'working') group.position.y = baseY + Math.sin(t * 2.1 + phase) * 0.035;
      else group.position.y = baseY;
      const ring = group.userData.ring;
      if (ring) {
        if (st === 'waiting_review') {
          ring.scale.setScalar(1 + Math.sin(t * 2.4) * 0.07);
          ring.material.opacity = 0.7 + Math.sin(t * 2.4) * 0.25;
        } else {
          ring.scale.setScalar(1);
          ring.material.opacity = 0.9;
        }
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    const canvas = this.canvas;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    if (this.scene) {
      this.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
    }
    if (this.renderer) this.renderer.dispose();
    this.agentNodes.clear();
  }
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}
