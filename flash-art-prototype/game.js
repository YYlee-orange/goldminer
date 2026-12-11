(() => {
  const { pivot, drawLandscape, drawRig, drawHook } = MineArt;
  const stage = document.querySelector("#stage");
  const canvas = document.querySelector("#mine");
  const status = document.querySelector("#status");
  const pauseButton = document.querySelector("#pause");
  const pauseLabel = document.querySelector("#pause-label");
  const pausePanel = document.querySelector("#pause-panel");
  const resumeButton = document.querySelector("#resume");
  const launchButton = document.querySelector("#launch");
  const ctx = canvas.getContext("2d", { alpha: false });
  const background = document.createElement("canvas");
  const landscape = background.getContext("2d", { alpha: false });

  const restLength = 74;
  const swingArc = .88;
  const swingSpeed = 2.55;
  const statusLabels = {
    swinging: "摆动中",
    extending: "出钩中",
    closing: "收钩中",
    retracting: "收钩中",
  };

  let phase = "swinging";
  let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let swingTime = -.25;
  let sceneTime = 0;
  let angle = Math.sin(swingTime) * swingArc;
  let length = restLength;
  let closeTime = 0;
  let frame = 0;
  let previous = 0;
  let camera;

  function updateControls() {
    const label = paused ? "已暂停" : statusLabels[phase];
    if (status.textContent !== label) status.textContent = label;
    pauseButton.dataset.paused = paused;
    pauseButton.setAttribute("aria-expanded", String(paused));
    stage.dataset.paused = paused;
    pauseLabel.textContent = paused ? "继续" : "暂停";
    launchButton.setAttribute("aria-disabled", String(paused || phase !== "swinging"));
  }

  function setPhase(value) {
    phase = value;
    updateControls();
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const density = Math.min(devicePixelRatio || 1, 2);
    // Scale the miner against the viewport while reserving most of it for the soil.
    const scale = Math.min(bounds.height / 1240, bounds.width / 310);
    const portrait = bounds.width < bounds.height * .75;
    const horizonRatio = portrait ? .19 : .17;
    const narrowClearance = portrait && bounds.width <= 360 ? 72 + 157 * scale : 0;
    const horizon = Math.max(bounds.height * horizonRatio, narrowClearance);
    const anchor = bounds.width / 2 - 43 * scale;
    const x = anchor - pivot.x * scale;
    const y = horizon - pivot.y * scale;
    camera = {
      scale: scale * density,
      x: x * density,
      y: y * density,
      left: -x / scale,
      right: (bounds.width - x) / scale,
      depth: (bounds.height - horizon) / scale,
    };

    canvas.width = background.width = Math.round(bounds.width * density);
    canvas.height = background.height = Math.round(bounds.height * density);
    landscape.setTransform(density, 0, 0, density, 0, 0);
    landscape.lineCap = "round";
    landscape.lineJoin = "round";
    drawLandscape(landscape, bounds.width, bounds.height, horizon, anchor);
    length = Math.min(length, hookLimit());
    paint();
  }

  function hookLimit() {
    const cross = -Math.sin(angle);
    const yLimit = (camera.depth - 43) / Math.cos(angle);
    const sideRoom = cross < 0 ? pivot.x - camera.left : camera.right - pivot.x;
    const xLimit = Math.abs(cross) > .01 ? (sideRoom - 35) / Math.abs(cross) : Infinity;
    return Math.max(restLength, Math.min(yLimit, xLimit));
  }

  function fire() {
    if (!camera || paused || phase !== "swinging") return;
    setPhase("extending");
    requestFrame();
  }

  function tick(dt) {
    sceneTime += dt;

    switch (phase) {
      case "swinging":
        swingTime = (swingTime + dt * swingSpeed) % (2 * Math.PI);
        angle = Math.sin(swingTime) * swingArc;
        break;
      case "extending": {
        const limit = hookLimit();
        length = Math.min(limit, length + dt * camera.depth * 1.65);
        if (length === limit) {
          closeTime = 0;
          setPhase("closing");
        }
        break;
      }
      case "closing":
        closeTime += dt;
        if (closeTime >= .12) setPhase("retracting");
        break;
      case "retracting":
        length = Math.max(restLength, length - dt * camera.depth * 1.15);
        if (length === restLength) setPhase("swinging");
        break;
    }
  }

  function paint() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(background, 0, 0);
    ctx.setTransform(camera.scale, 0, 0, camera.scale, camera.x, camera.y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let grip = 0;
    if (phase === "closing") grip = Math.min(1, closeTime / .12);
    if (phase === "retracting") grip = Math.min(1, (length - restLength) / 32);
    drawHook(ctx, angle, length, grip);
    const effort = phase === "retracting" ? 1 : phase === "extending" ? -.45 : 0;
    drawRig(ctx, angle, (length - restLength) / 24 + angle * .65, effort, sceneTime);
  }

  function animate(now) {
    frame = 0;
    if (paused || !camera) return;
    const dt = previous ? Math.min(.05, (now - previous) / 1000) : 0;
    previous = now;
    tick(dt);
    paint();
    requestFrame();
  }

  function requestFrame() {
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function setPaused(value) {
    paused = value;
    previous = 0;
    updateControls();
    if (paused) {
      cancelAnimationFrame(frame);
      frame = 0;
      pausePanel.showModal();
    } else {
      pausePanel.close();
      pauseButton.focus();
      requestFrame();
    }
  }

  pauseButton.addEventListener("click", () => setPaused(!paused));
  resumeButton.addEventListener("click", () => setPaused(false));
  pausePanel.addEventListener("cancel", (event) => {
    event.preventDefault();
    setPaused(false);
  });
  launchButton.addEventListener("click", fire);
  stage.addEventListener("click", fire);
  window.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === "Space" && event.target instanceof HTMLButtonElement) return;
    if (event.code !== "Space" && event.code !== "ArrowDown") return;
    event.preventDefault();
    if (!event.repeat) fire();
  });

  new ResizeObserver(resize).observe(stage);
  window.addEventListener("resize", resize);
  resize();
  updateControls();
  if (paused) pausePanel.showModal();
  else requestFrame();
})();
