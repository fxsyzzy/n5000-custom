// ============================================================
// 方程式 3D 赛车模型（抽取自 f1-3d/index.html 的 createCar）
// 依赖：three.js（r185+，WebGL）
//
// 用法：
//   import * as THREE from 'three';
//   import { createCar } from './car-model.js';
//   const car = createCar(THREE, 0xff3b30, 0xffffff); // 车身色, 强调色
//   scene.add(car);
//
// 返回：THREE.Group
//   car.userData.wheels      // 4 个轮子 Group，前两个（0、1）可通过 rotation.y 转向
//   car.userData.brakeLights // 2 个刹车灯 Mesh，可调 material.emissiveIntensity
//
// 说明：模型用程序化几何体拼装（无外部贴图/模型文件），包含
//   单体壳 / 鼻锥 / 前翼 / 侧箱 / 引擎盖 / 进气箱 / 尾翼 / 后视镜 /
//   座舱与车手（头盔面罩条纹）/ 悬挂 / 轮胎轮毂刹车盘 / 涂装号码 / 刹车灯
// ============================================================
export function createCar(THREE, bodyColor = 0xff3b30, accentColor = 0xffffff) {
	const g = new THREE.Group();
	const bodyMat = new THREE.MeshPhysicalMaterial({ color: bodyColor, roughness: 0.16, metalness: 0.5, clearcoat: 1.0, clearcoatRoughness: 0.06 });
	const carbon = new THREE.MeshPhysicalMaterial({ color: 0x121418, roughness: 0.38, metalness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
	const tireMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.95 });
	const rimMat = new THREE.MeshStandardMaterial({ color: 0xb7c1cf, roughness: 0.2, metalness: 1.0 });
	const discMat = new THREE.MeshStandardMaterial({ color: 0x30353c, roughness: 0.55, metalness: 0.85 });
	const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f8fb, roughness: 0.22, metalness: 0.3, clearcoat: 0.8 });
	const accentMat = new THREE.MeshPhysicalMaterial({ color: accentColor || 0xf2f2f2, roughness: 0.2, metalness: 0.4, clearcoat: 0.8 });
	const helmetMat = new THREE.MeshPhysicalMaterial({ color: accentColor || 0xffffff, roughness: 0.15, metalness: 0.25, clearcoat: 1 });
	const suitMat = new THREE.MeshStandardMaterial({ color: 0xe9edf2, roughness: 0.85 });
	const redMat = new THREE.MeshStandardMaterial({ color: 0x3a0505, emissive: 0xff1a1a, emissiveIntensity: 0.35, roughness: 0.35 });

	function add(mesh, x, y, z, rx, ry, rz, shadow) {
		mesh.position.set(x, y, z);
		if (rx) mesh.rotation.x = rx;
		if (ry) mesh.rotation.y = ry;
		if (rz) mesh.rotation.z = rz;
		if (shadow) { mesh.castShadow = true; mesh.receiveShadow = true; }
		g.add(mesh);
		return mesh;
	}
	function tube(points, r, mat) {
		const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
		const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, r, 6, false), mat);
		g.add(mesh);
		return mesh;
	}

	// 单体壳（敞篷座舱：底板 + 侧壁 + 前后隔板，上方开放）
	add(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 2.1), carbon), 0, 0.3, 0.05, 0, 0, 0, true);
	[-1, 1].forEach(sx => {
		add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 1.95), bodyMat), sx * 0.27, 0.43, 0.05, 0, 0, sx * 0.1, true);
	});
	// 前隔板（低矮，不挡车手）
	add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.1), bodyMat), 0, 0.5, 1.02, 0, 0, 0, true);
	// 后隔板
	add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.3, 0.12), bodyMat), 0, 0.55, -0.95, 0, 0, 0, true);
	// 长鼻锥
	{
		const prof = [];
		for (let i = 0; i <= 10; i++) {
			const t = i / 10;
			prof.push(new THREE.Vector2(0.10 + 0.21 * Math.pow(1 - t, 0.75), t * 2.0));
		}
		const nose = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), bodyMat);
		nose.rotation.x = Math.PI / 2;
		nose.position.set(0, 0.52, 1.0);
		nose.castShadow = true;
		g.add(nose);
		const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), accentMat);
		tip.position.set(0, 0.52, 2.98);
		g.add(tip);
		add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.12), carbon), 0, 0.5, 1.02, 0, 0, 0, true);
	}
	// 前翼
	add(new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.04, 0.55), carbon), 0, 0.17, 2.78, 0.02, 0, 0, true);
	add(new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.03, 0.3), carbon), 0, 0.24, 2.62, -0.16);
	add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.03, 0.26), whiteMat), 0, 0.3, 2.48, -0.26);
	[-0.96, 0.96].forEach(x => {
		add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.72), whiteMat), x, 0.26, 2.72);
		add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.26), carbon), x * 0.86, 0.42, 2.5, -0.3);
	});
	[-0.1, 0.1].forEach(x => add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.3), carbon), x, 0.34, 2.62));
	// 侧箱
	[-1, 1].forEach(sx => {
		const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 1.75, 20), bodyMat);
		pod.rotation.x = Math.PI / 2;
		pod.position.set(sx * 0.6, 0.5, -0.15);
		pod.castShadow = true;
		g.add(pod);
		const inlet = new THREE.Mesh(new THREE.CircleGeometry(0.21, 18), carbon);
		inlet.position.set(sx * 0.6, 0.54, 0.72);
		inlet.scale.set(1, 1.2, 1);
		g.add(inlet);
		const inletRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 6, 18), accentMat);
		inletRim.position.set(sx * 0.6, 0.54, 0.725);
		inletRim.scale.set(1, 1.2, 1);
		g.add(inletRim);
		add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.9), carbon), sx * 0.74, 0.4, 0.85, 0.15);
		add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.55), whiteMat), sx * 0.78, 0.5, 0.5, 0.1);
	});
	// 底板 / 扩散器
	add(new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.04, 3.5), carbon), 0, 0.17, -0.15, 0, 0, 0, true);
	add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.26, 0.6), carbon), 0, 0.32, -2.0, -0.32);
	for (let i = -2; i <= 2; i++) {
		add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.24, 0.55), carbon), i * 0.24, 0.34, -2.0, -0.32);
	}
	// 引擎盖
	{
		const prof = [];
		for (let i = 0; i <= 10; i++) {
			const t = i / 10;
			prof.push(new THREE.Vector2(0.1 + 0.2 * Math.pow(1 - t, 0.8), t * 1.6));
		}
		const cover = new THREE.Mesh(new THREE.LatheGeometry(prof, 20), bodyMat);
		cover.rotation.x = Math.PI / 2;
		cover.position.set(0, 0.8, -2.05);
		cover.castShadow = true;
		g.add(cover);
	}
	// 进气箱 + T-Cam
	const airbox = new THREE.Mesh(new THREE.SphereGeometry(0.29, 20, 14), bodyMat);
	airbox.scale.set(0.82, 1.05, 1.35);
	airbox.position.set(0, 1.08, -0.72);
	airbox.castShadow = true;
	g.add(airbox);
	const intake = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), carbon);
	intake.scale.set(1, 1.35, 1);
	intake.position.set(0, 1.1, -0.4);
	g.add(intake);
	add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 6), carbon), 0, 1.38, -0.5);
	add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.1), carbon), 0, 1.55, -0.5);
	[-0.18, 0.18].forEach(x => add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.12), bodyMat), x, 1.55, -0.5));
	// 尾翼
	add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.045, 0.5), carbon), 0, 1.02, -2.28, 0.1, 0, 0, true);
	add(new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.035, 0.28), whiteMat), 0, 1.18, -2.34, 0.32);
	[-0.7, 0.7].forEach(x => add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.55, 0.68), accentMat), x, 1.12, -2.28));
	add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.4), carbon), 0, 0.84, -2.22);
	add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.16), carbon), 0, 1.27, -2.16);
	// 后视镜
	[-0.5, 0.5].forEach(x => {
		tube([[x * 0.75, 0.78, 0.42], [x, 0.86, 0.5], [x, 0.9, 0.52]], 0.018, carbon);
		const mir = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.055), accentMat);
		mir.position.set(x, 0.9, 0.54);
		g.add(mir);
	});
	// 座舱空腔 + 车手
	add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.85), carbon), 0, 0.6, 0.3);
	const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 22), accentMat);
	rim.rotation.x = Math.PI / 2;
	rim.scale.set(1, 1.7, 1);
	rim.position.set(0, 0.6, 0.3);
	g.add(rim);
	const driver = new THREE.Group();
	const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.08), new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.9 }));
	seat.position.set(0, 0.72, -0.02);
	driver.add(seat);
	// 躯干（亮色赛车服，明显区别于车身）
	const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.24, 4, 12), suitMat);
	torso.position.set(0, 0.72, 0.18);
	driver.add(torso);
	// 肩部
	[-1, 1].forEach(sx => {
		const sh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), suitMat);
		sh.position.set(sx * 0.13, 0.78, 0.2);
		driver.add(sh);
	});
	// 头盔（亮色 + 深色面罩 + 白色条纹）
	const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 22, 16), helmetMat);
	helmet.position.set(0, 1.0, 0.24);
	driver.add(helmet);
	const visor = new THREE.Mesh(new THREE.SphereGeometry(0.178, 22, 14, Math.PI * 0.72, Math.PI * 0.56, Math.PI * 0.32, Math.PI * 0.36),
		new THREE.MeshPhysicalMaterial({ color: 0x0a0c10, roughness: 0.06, metalness: 0.5, clearcoat: 1 }));
	visor.position.set(0, 1.0, 0.24);
	driver.add(visor);
	const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 18, Math.PI), whiteMat);
	stripe.position.set(0, 1.0, 0.24);
	stripe.rotation.x = Math.PI / 2;
	driver.add(stripe);
	const sw = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.024, 6, 16, Math.PI * 1.45), carbon);
	sw.position.set(0, 0.86, 0.5);
	sw.rotation.x = -0.5;
	sw.rotation.z = Math.PI * 0.78;
	driver.add(sw);
	driver.traverse(o => { if (o.isMesh) o.castShadow = true; });
	g.add(driver);
	add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.14), accentMat), 0, 0.82, -0.12);
	// 悬挂
	[[1.55, 1], [-1.55, -1]].forEach(([z]) => {
		[-1, 1].forEach(sx => {
			tube([[sx * 0.24, 0.56, z], [sx * 0.55, 0.5, z], [sx * 0.84, 0.38, z]], 0.018, carbon);
			tube([[sx * 0.24, 0.34, z], [sx * 0.55, 0.38, z], [sx * 0.84, 0.34, z]], 0.018, carbon);
			tube([[sx * 0.3, 0.6, z * 0.92], [sx * 0.62, 0.5, z * 0.9]], 0.014, carbon);
			tube([[sx * 0.32, 0.38, z * 0.9], [sx * 0.8, 0.36, z * 0.94]], 0.014, carbon);
		});
	});
	// 车轮
	const wheels = [];
	[[-0.92, 1.55, 0.30], [0.92, 1.55, 0.30], [-0.95, -1.55, 0.40], [0.95, -1.55, 0.40]].forEach(([x, z, width], i) => {
		const w = new THREE.Group();
		w.position.set(x, 0.35, z);
		const prof = [];
		const hw = width / 2;
		prof.push(new THREE.Vector2(0.28, -hw));
		prof.push(new THREE.Vector2(0.335, -hw * 0.92));
		prof.push(new THREE.Vector2(0.35, -hw * 0.55));
		prof.push(new THREE.Vector2(0.35, hw * 0.55));
		prof.push(new THREE.Vector2(0.335, hw * 0.92));
		prof.push(new THREE.Vector2(0.28, hw));
		const tire = new THREE.Mesh(new THREE.LatheGeometry(prof, 26), tireMat);
		tire.rotation.z = Math.PI / 2;
		tire.castShadow = true;
		w.add(tire);
		const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.018, 6, 24), accentMat);
		ring.rotation.y = Math.PI / 2;
		ring.position.x = (i % 2 === 0 ? -hw : hw);
		w.add(ring);
		const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, width * 0.62, 20), rimMat);
		rim.rotation.z = Math.PI / 2;
		w.add(rim);
		const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.03, 20), discMat);
		disc.rotation.z = Math.PI / 2;
		disc.position.x = (i % 2 === 0 ? 1 : -1) * width * 0.2;
		w.add(disc);
		for (let k = 0; k < 8; k++) {
			const spoke = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, 0.31, 0.035), rimMat);
			spoke.rotation.x = (k / 8) * Math.PI;
			spoke.rotation.z = Math.PI / 2;
			w.add(spoke);
		}
		const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.11), redMat);
		caliper.position.set(0, 0.06, z > 0 ? -0.16 : 0.16);
		w.add(caliper);
		w.traverse(o => { if (o.isMesh && o !== tire) o.castShadow = false; });
		g.add(w);
		wheels.push(w);
	});
	// 涂装
	add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 1.5), whiteMat), 0, 0.735, 1.35);
	add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 1.3), whiteMat), 0, 1.09, -1.1);
	[-1, 1].forEach(sx => add(new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.5), whiteMat), sx * 0.86, 0.56, -0.2));
	// 号码
	{
		const c = document.createElement('canvas'); c.width = 64; c.height = 64;
		const ng = c.getContext('2d');
		ng.fillStyle = 'rgba(255,255,255,.96)'; ng.beginPath(); ng.arc(32, 32, 28, 0, Math.PI * 2); ng.fill();
		ng.fillStyle = '#15181f'; ng.font = 'bold 38px sans-serif'; ng.textAlign = 'center'; ng.textBaseline = 'middle';
		ng.fillText(String(1 + (bodyColor % 9)), 32, 34);
		const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
		const num = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
		num.position.set(0, 0.62, 1.35); num.rotation.x = -Math.PI / 2;
		g.add(num);
	}
	// 刹车灯
	const brakeLights = [];
	[-0.4, 0.4].forEach(bx => {
		const bl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.045), redMat.clone());
		bl.position.set(bx, 0.86, -2.2);
		bl.material.emissiveIntensity = 0.25;
		g.add(bl);
		brakeLights.push(bl);
	});
	g.userData.brakeLights = brakeLights;
	g.userData.wheels = wheels;
	g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
	return g;
}
