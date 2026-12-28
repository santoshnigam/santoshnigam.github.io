const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(pointer: fine)");
const preferenceKey = "santosh-portfolio-preferences";
const defaultPreferences = {
  masterSound: false,
  ambientSound: true,
  interactionSound: true,
  volume: 30,
  animations: !prefersReducedMotion.matches,
  cursor: finePointer.matches && !prefersReducedMotion.matches
};

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || "{}");
    return { ...defaultPreferences, ...saved };
  } catch {
    return { ...defaultPreferences };
  }
}

let preferences = readPreferences();
let audioContext;
let masterGain;
let ambientGain;
let ambientStarted = false;
let typingTimer;
let toastTimer;

const body = document.body;
const menuButton = document.getElementById("menuBtn");
const navLinks = document.getElementById("navLinks");
const photoCard = document.getElementById("photoCard");
const contactForm = document.getElementById("contactForm");
const settingsPanel = document.getElementById("settingsPanel");
const settingsButton = document.getElementById("settingsToggle");
const soundButton = document.getElementById("soundToggle");
const volumeControl = document.getElementById("soundVolume");
const volumeValue = document.getElementById("volumeValue");
const canvas = document.getElementById("scene");
const canvasContext = canvas.getContext("2d", { alpha: true });
let reduceMotion = prefersReducedMotion.matches;

function savePreferences() {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify(preferences));
  } catch {
    showToast("Preferences will only last for this visit.");
  }
}

function showToast(message) {
  const toast = document.getElementById("interfaceToast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function updateAudioInterface() {
  soundButton.setAttribute("aria-pressed", String(preferences.masterSound));
  soundButton.setAttribute("aria-label", preferences.masterSound ? "Turn sound off" : "Turn sound on");
  soundButton.querySelector(".sound-label").textContent = preferences.masterSound ? "SOUND ON" : "SOUND OFF";
  document.querySelectorAll("[data-setting]").forEach(input => {
    const setting = input.dataset.setting;
    input.checked = Boolean(preferences[setting]);
  });
  volumeControl.value = String(preferences.volume);
  volumeValue.value = `${preferences.volume}%`;
  volumeValue.textContent = `${preferences.volume}%`;
  updateAudioLevels();
}

function applyVisualPreferences() {
  const motionEnabled = preferences.animations && !reduceMotion;
  body.classList.toggle("animations-off", !motionEnabled);
  body.classList.toggle("cursor-enabled", preferences.cursor && finePointer.matches && motionEnabled);
  document.getElementById("animationSetting").checked = motionEnabled;
  document.getElementById("animationSetting").disabled = reduceMotion;
  document.getElementById("cursorSetting").checked = preferences.cursor && finePointer.matches && motionEnabled;
  document.getElementById("cursorSetting").disabled = !finePointer.matches || reduceMotion;

  if (motionEnabled) {
    startTypingEffect();
    startBackground();
  } else {
    clearTimeout(typingTimer);
    document.getElementById("typing").textContent = "Web Developer";
    stopBackground();
    finishBoot();
  }

  if (reduceMotion) {
    finishBoot();
  }
}

function ensureAudio() {
  if (!preferences.masterSound) return false;

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    showToast("Audio is not supported by this browser.");
    preferences.masterSound = false;
    updateAudioInterface();
    savePreferences();
    return false;
  }

  if (!audioContext) {
    audioContext = new AudioContextConstructor();
    masterGain = audioContext.createGain();
    ambientGain = audioContext.createGain();
    ambientGain.connect(masterGain);
    masterGain.connect(audioContext.destination);
    startAmbient();
    updateAudioLevels();
  }

  if (audioContext.state === "suspended") {
    audioContext.resume().catch(() => showToast("Audio could not be started. Check your browser settings."));
  }
  return true;
}

function updateAudioLevels() {
  if (!audioContext || !masterGain || !ambientGain) return;
  const now = audioContext.currentTime;
  const masterLevel = preferences.masterSound ? preferences.volume / 100 : 0;
  const ambientLevel = preferences.ambientSound ? 0.055 : 0;
  masterGain.gain.setTargetAtTime(masterLevel, now, 0.12);
  ambientGain.gain.setTargetAtTime(ambientLevel, now, 0.7);
}

function startAmbient() {
  if (ambientStarted || !audioContext) return;
  ambientStarted = true;
  const filter = audioContext.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 380;
  filter.connect(ambientGain);

  [
    { frequency: 55, type: "sine", volume: 0.7 },
    { frequency: 82.41, type: "triangle", volume: 0.18 },
    { frequency: 110, type: "sine", volume: 0.12 }
  ].forEach(tone => {
    const oscillator = audioContext.createOscillator();
    const level = audioContext.createGain();
    oscillator.type = tone.type;
    oscillator.frequency.value = tone.frequency;
    level.gain.value = tone.volume;
    oscillator.connect(level);
    level.connect(filter);
    oscillator.start();
  });
}

const soundNotes = {
  click: [740],
  nav: [520, 780],
  hover: [980],
  profile: [440, 660, 990],
  project: [590, 880],
  social: [660],
  menuOpen: [330, 494, 660],
  menuClose: [660, 494, 330],
  socialGithub: [392, 587],
  socialLinkedIn: [698, 880],
  socialFacebook: [523, 659],
  socialEmail: [784, 587],
  success: [523, 659, 784],
  error: [230, 180],
  boot: [440, 660, 880]
};
let lastHoverSound = 0;

function playSound(kind) {
  if (!preferences.masterSound || !preferences.interactionSound || !ensureAudio()) return;
  const now = audioContext.currentTime;
  const notes = soundNotes[kind] || soundNotes.click;
  notes.forEach((frequency, index) => {
    const start = now + index * 0.055;
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = kind === "error" ? "sawtooth" : "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(kind === "hover" ? 0.012 : 0.04, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + (kind === "hover" ? 0.065 : 0.16));
    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.start(start);
    oscillator.stop(start + 0.18);
  });
}

soundButton.addEventListener("click", () => {
  preferences.masterSound = !preferences.masterSound;
  updateAudioInterface();
  savePreferences();
  if (preferences.masterSound) {
    if (!ensureAudio()) {
      showToast("Sound could not be enabled in this browser.");
      return;
    }
    playSound("success");
    showToast("Sound enabled. Ambient audio and interface tones are ready.");
  } else {
    showToast("Sound disabled.");
  }
});

document.querySelectorAll("[data-setting]").forEach(input => {
  input.addEventListener("change", () => {
    preferences[input.dataset.setting] = input.checked;
    if (input.dataset.setting === "masterSound" && preferences.masterSound) ensureAudio();
    updateAudioInterface();
    applyVisualPreferences();
    savePreferences();
    if (input.dataset.setting === "masterSound" && preferences.masterSound) playSound("success");
  });
});

volumeControl.addEventListener("input", () => {
  preferences.volume = Number(volumeControl.value);
  updateAudioInterface();
  savePreferences();
});

function setSettingsOpen(open) {
  settingsPanel.setAttribute("aria-hidden", String(!open));
  settingsButton.setAttribute("aria-expanded", String(open));
  if (open) document.getElementById("settingsClose").focus();
  else settingsButton.focus();
}

settingsButton.addEventListener("click", () => {
  setSettingsOpen(settingsPanel.getAttribute("aria-hidden") === "true");
  playSound("click");
});

document.getElementById("settingsClose").addEventListener("click", () => setSettingsOpen(false));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && settingsPanel.getAttribute("aria-hidden") === "false") {
    setSettingsOpen(false);
  }
});

menuButton.addEventListener("click", () => {
  const open = navLinks.classList.toggle("open");
  menuButton.textContent = open ? "✕" : "☰";
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  playSound(open ? "menuOpen" : "menuClose");
});

document.querySelectorAll(".nav-links a").forEach(link => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuButton.textContent = "☰";
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "Open menu");
    playSound("nav");
  });
});

const roles = [
  "Cybersecurity Enthusiast",
  "Web Developer",
  "Python Developer",
  "UI/UX Designer",
  "Network Engineer"
];
let roleIndex = 0;
let charIndex = 0;
let deleting = false;

function startTypingEffect() {
  clearTimeout(typingTimer);
  const element = document.getElementById("typing");
  if (!preferences.animations || reduceMotion) {
    element.textContent = roles[roleIndex];
    return;
  }

  function typeNext() {
    if (!preferences.animations || reduceMotion) return;
    const role = roles[roleIndex];
    element.textContent = role.substring(0, charIndex);
    if (!deleting && charIndex < role.length) {
      charIndex += 1;
      typingTimer = setTimeout(typeNext, 75);
    } else if (!deleting) {
      deleting = true;
      typingTimer = setTimeout(typeNext, 1250);
    } else if (charIndex > 0) {
      charIndex -= 1;
      typingTimer = setTimeout(typeNext, 38);
    } else {
      deleting = false;
      roleIndex = (roleIndex + 1) % roles.length;
      typingTimer = setTimeout(typeNext, 250);
    }
  }
  typeNext();
}

photoCard.addEventListener("click", () => {
  const active = photoCard.classList.toggle("active");
  photoCard.setAttribute("aria-pressed", String(active));
  photoCard.style.transform = "";
  playSound("profile");
});

photoCard.addEventListener("keydown", event => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    photoCard.click();
  }
});

if (finePointer.matches) {
  photoCard.addEventListener("mousemove", event => {
    if (!preferences.animations || reduceMotion || photoCard.classList.contains("active")) return;
    const rect = photoCard.getBoundingClientRect();
    const rotateY = ((event.clientX - rect.left) / rect.width - 0.5) * 14;
    const rotateX = (0.5 - (event.clientY - rect.top) / rect.height) * 14;
    photoCard.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
  });
  photoCard.addEventListener("mouseleave", () => { photoCard.style.transform = ""; });

  document.querySelectorAll(".project").forEach(card => {
    card.addEventListener("mousemove", event => {
      if (!preferences.animations || reduceMotion) return;
      const rect = card.getBoundingClientRect();
      const rotateY = ((event.clientX - rect.left) / rect.width - 0.5) * 8;
      const rotateX = (0.5 - (event.clientY - rect.top) / rect.height) * 8;
      card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
    });
    card.addEventListener("mouseleave", () => { card.style.transform = ""; });
  });
}

document.querySelectorAll(".hero-buttons .btn").forEach(button => {
  button.classList.add("magnetic");
  button.addEventListener("pointermove", event => {
    if (!preferences.animations || reduceMotion || !finePointer.matches) return;
    const rect = button.getBoundingClientRect();
    button.style.setProperty("--mag-x", `${(event.clientX - rect.left - rect.width / 2) * 0.08}px`);
    button.style.setProperty("--mag-y", `${(event.clientY - rect.top - rect.height / 2) * 0.08}px`);
  });
  button.addEventListener("pointerleave", () => {
    button.style.removeProperty("--mag-x");
    button.style.removeProperty("--mag-y");
  });
});

const hoverTargets = [
  [".nav-links a", "nav"],
  [".project, .project-link", "project"],
  [".social-links a", "social"],
  ["button, .btn", "hover"]
];
document.addEventListener("pointerover", event => {
  const now = performance.now();
  if (now - lastHoverSound < 130) return;
  for (const [selector, type] of hoverTargets) {
    if (event.target.closest(selector)) {
      lastHoverSound = now;
      playSound(type);
      return;
    }
  }
});

document.addEventListener("click", event => {
  if (preferences.masterSound && !audioContext) ensureAudio();
  if (event.target.closest(".menu, .sound-toggle, .settings-toggle, .settings-close")) return;
  if (event.target.closest(".project")) playSound("project");
  else if (event.target.closest(".social-links a")) {
    const social = event.target.closest(".social-links a").getAttribute("aria-label");
    const sound = {
      GitHub: "socialGithub",
      LinkedIn: "socialLinkedIn",
      Facebook: "socialFacebook",
      Email: "socialEmail"
    }[social] || "social";
    playSound(sound);
  }
  else if (event.target.closest(".setting-row, .setting-volume")) playSound("click");
  else if (event.target.closest("button, .btn, .project-link")) playSound("click");
});

document.querySelectorAll(".contact-form input, .contact-form textarea").forEach((field, index) => {
  field.setAttribute("aria-label", ["Your name", "Your email", "Subject", "Message"][index]);
});

let lastFormError = 0;
contactForm.addEventListener("invalid", () => {
  const now = performance.now();
  if (now - lastFormError > 450) playSound("error");
  lastFormError = now;
}, true);

contactForm.addEventListener("submit", event => {
  event.preventDefault();
  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const subject = document.getElementById("subject").value.trim();
  const message = document.getElementById("message").value.trim();
  const status = document.getElementById("formStatus");
  if (!name || !email || !subject || !message) {
    status.textContent = "Please fill all fields.";
    playSound("error");
    return;
  }
  const bodyText = `Name: ${name}\nEmail: ${email}\n\n${message}`;
  const mailto = `mailto:santoshkannauziya@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
  status.textContent = "Opening your email application...";
  playSound("success");
  window.location.href = mailto;
});

const topButton = document.getElementById("topBtn");
window.addEventListener("scroll", () => {
  topButton.style.display = window.scrollY > 450 ? "block" : "none";
}, { passive: true });
topButton.addEventListener("click", () => window.scrollTo({
  top: 0,
  behavior: preferences.animations && !reduceMotion ? "smooth" : "auto"
}));

document.getElementById("year").textContent = new Date().getFullYear();

if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("show");
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(element => revealObserver.observe(element));

  const sectionObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const link = document.querySelector(`.nav-links a[href="#${entry.target.id}"]`);
      document.querySelectorAll(".nav-links a").forEach(item => item.removeAttribute("aria-current"));
      if (link) link.setAttribute("aria-current", "location");
    });
  }, { rootMargin: "-35% 0px -55% 0px" });
  document.querySelectorAll("main section[id], body > section[id]").forEach(section => sectionObserver.observe(section));
} else {
  document.querySelectorAll(".reveal").forEach(element => element.classList.add("show"));
}

const cursor = document.getElementById("cyberCursor");
const pointerHistory = Array.from({ length: 5 }, () => ({ x: 0, y: 0 }));
let cursorX = -100;
let cursorY = -100;
let cursorFrame;

if (finePointer.matches) {
  document.addEventListener("pointermove", event => {
    cursorX = event.clientX;
    cursorY = event.clientY;
    pointerHistory.forEach(point => {
      if (point.x === 0 && point.y === 0) {
        point.x = cursorX;
        point.y = cursorY;
      }
    });
    if (!cursorFrame && body.classList.contains("cursor-enabled")) {
      cursorFrame = requestAnimationFrame(renderCursor);
    }
  });

  function renderCursor() {
    cursorFrame = 0;
    if (!body.classList.contains("cursor-enabled")) return;
    cursor.style.transform = `translate3d(${cursorX}px,${cursorY}px,0)`;
    let lastX = cursorX;
    let lastY = cursorY;
    let moving = false;
    cursor.querySelectorAll(".cursor-trail").forEach((trail, index) => {
      const point = pointerHistory[index];
      const distance = Math.hypot(lastX - point.x, lastY - point.y);
      point.x += (lastX - point.x) * 0.31;
      point.y += (lastY - point.y) * 0.31;
      if (distance > 0.5) moving = true;
      trail.style.transform = `translate3d(${point.x - cursorX}px,${point.y - cursorY}px,0) translate(-50%,-50%) scale(${1 - index * 0.12})`;
      lastX = point.x;
      lastY = point.y;
    });
    if (moving) cursorFrame = requestAnimationFrame(renderCursor);
  }

  for (let index = 0; index < pointerHistory.length; index += 1) {
    const trail = document.createElement("span");
    trail.className = "cursor-trail";
    cursor.appendChild(trail);
  }

  document.addEventListener("pointerover", event => {
    cursor.classList.toggle("is-hovering", Boolean(event.target.closest("a, button, .project, .profile-card")));
  });
  document.addEventListener("pointerdown", () => {
    cursor.classList.add("is-clicking");
    setTimeout(() => cursor.classList.remove("is-clicking"), 260);
  });
}

const columns = [];
const particles = [];
let canvasWidth = 0;
let canvasHeight = 0;
let backgroundFrame = 0;
let lastBackgroundFrame = 0;
const glyphs = "01ABCDEF";

function resizeBackground() {
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvasWidth = window.innerWidth;
  canvasHeight = window.innerHeight;
  canvas.width = Math.round(canvasWidth * ratio);
  canvas.height = Math.round(canvasHeight * ratio);
  canvasContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  columns.length = 0;
  const count = Math.min(48, Math.ceil(canvasWidth / 34));
  for (let index = 0; index < count; index += 1) {
    columns.push({ x: index * (canvasWidth / count), y: Math.random() * canvasHeight, speed: 0.25 + Math.random() * 0.75 });
  }
  particles.length = 0;
  const particleCount = Math.min(28, Math.max(12, Math.floor(canvasWidth / 48)));
  for (let index = 0; index < particleCount; index += 1) {
    particles.push({
      x: Math.random() * canvasWidth,
      y: Math.random() * canvasHeight,
      vx: (Math.random() - 0.5) * 0.16,
      vy: (Math.random() - 0.5) * 0.16
    });
  }
}

function drawBackground(time) {
  backgroundFrame = 0;
  if (!preferences.animations || reduceMotion || document.hidden) return;
  if (time - lastBackgroundFrame < 40) {
    backgroundFrame = requestAnimationFrame(drawBackground);
    return;
  }
  lastBackgroundFrame = time;
  canvasContext.clearRect(0, 0, canvasWidth, canvasHeight);
  canvasContext.font = "10px ui-monospace, monospace";
  columns.forEach(column => {
    canvasContext.fillStyle = "rgba(60,190,210,.14)";
    canvasContext.fillText(glyphs[Math.floor(Math.random() * glyphs.length)], column.x, column.y);
    column.y += column.speed;
    if (column.y > canvasHeight && Math.random() > 0.985) column.y = -12;
  });

  particles.forEach((particle, index) => {
    particle.x += particle.vx;
    particle.y += particle.vy;
    if (particle.x < 0 || particle.x > canvasWidth) particle.vx *= -1;
    if (particle.y < 0 || particle.y > canvasHeight) particle.vy *= -1;
    canvasContext.beginPath();
    canvasContext.arc(particle.x, particle.y, 1.1, 0, Math.PI * 2);
    canvasContext.fillStyle = "rgba(87,220,239,.36)";
    canvasContext.fill();
    for (let next = index + 1; next < particles.length; next += 1) {
      const other = particles[next];
      const dx = particle.x - other.x;
      const dy = particle.y - other.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 125) continue;
      canvasContext.beginPath();
      canvasContext.moveTo(particle.x, particle.y);
      canvasContext.lineTo(other.x, other.y);
      canvasContext.strokeStyle = `rgba(61,164,194,${(1 - distance / 125) * 0.08})`;
      canvasContext.stroke();
    }
  });
  backgroundFrame = requestAnimationFrame(drawBackground);
}

function startBackground() {
  if (!backgroundFrame && !document.hidden) backgroundFrame = requestAnimationFrame(drawBackground);
}

function stopBackground() {
  if (backgroundFrame) cancelAnimationFrame(backgroundFrame);
  backgroundFrame = 0;
  canvasContext.clearRect(0, 0, canvasWidth, canvasHeight);
}

window.addEventListener("resize", resizeBackground, { passive: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopBackground();
  else startBackground();
});
resizeBackground();

const bootScreen = document.getElementById("bootScreen");
const bootMessages = [
  "INITIALIZING SYSTEM...",
  "ESTABLISHING SECURE CONNECTION...",
  "WELCOME TO SANTOSH NIGAM PORTFOLIO"
];
let bootStarted = 0;
let bootFrame = 0;
let bootFinished = false;

function finishBoot() {
  if (bootFinished) return;
  bootFinished = true;
  if (bootFrame) cancelAnimationFrame(bootFrame);
  document.getElementById("bootProgress").style.width = "100%";
  document.getElementById("bootPercent").textContent = "100%";
  document.getElementById("bootMessage").textContent = bootMessages[2];
  bootScreen.classList.add("is-done");
  setTimeout(() => bootScreen.remove(), 500);
  if (preferences.masterSound) playSound("boot");
}

function animateBoot(time) {
  if (bootFinished) return;
  if (!bootStarted) bootStarted = time;
  const progress = Math.min((time - bootStarted) / 1850, 1);
  const percentage = Math.round(progress * 100);
  document.getElementById("bootProgress").style.width = `${percentage}%`;
  document.getElementById("bootPercent").textContent = `${String(percentage).padStart(2, "0")}%`;
  const messageIndex = progress < 0.36 ? 0 : progress < 0.72 ? 1 : 2;
  document.getElementById("bootMessage").textContent = bootMessages[messageIndex];
  if (progress < 1) bootFrame = requestAnimationFrame(animateBoot);
  else finishBoot();
}

document.getElementById("bootSkip").addEventListener("click", finishBoot);
if (preferences.animations && !reduceMotion) {
  bootScreen.classList.add("is-running");
  bootFrame = requestAnimationFrame(animateBoot);
}
else finishBoot();

updateAudioInterface();
applyVisualPreferences();

prefersReducedMotion.addEventListener("change", event => {
  reduceMotion = event.matches;
  if (reduceMotion) preferences.cursor = false;
  applyVisualPreferences();
  savePreferences();
});

finePointer.addEventListener("change", applyVisualPreferences);
