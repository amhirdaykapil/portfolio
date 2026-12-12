/**
 * ==========================================================================
 * PORTFOLIO APPLICATION LOGIC (script.js)
 * ==========================================================================
 * Clean, modular frontend logic for theme management, interactive elements,
 * scroll progress tracking, and animations.
 */

document.addEventListener("DOMContentLoaded", () => {
    initThemeToggle();
    initDynamicYear();
    initScrollIndicator();
    initHeroTitleTyping();
    initCaesioEyes();
    initCaesioChat();
    initAuroraParallax();
    initResumeModal();
    initCopyEmail();
    initContactForm();
    initCaesioWidget();
    initCertificateViewer();
});

/* --------------------------------------------------------------------------
   1. THEME TOGGLE & PERSISTENCE
   -------------------------------------------------------------------------- */
function initThemeToggle() {
    const themeToggleButtons = document.querySelectorAll("#theme-toggle, .theme-toggle");
    if (!themeToggleButtons.length) return;

    function getPreferredTheme() {
        const savedTheme = localStorage.getItem("theme");
        if (savedTheme) return savedTheme;
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }

    function applyTheme(theme, persist = false) {
        document.documentElement.setAttribute("data-theme", theme);
        if (persist) localStorage.setItem("theme", theme);

        // Update certificate icon src for fallback compatibility
        const certificateIcons = document.querySelectorAll(".certificate-nav-button img");
        certificateIcons.forEach((img) => {
            img.src = theme === "dark" ? "assets/medals_white.png" : "assets/medals.png";
        });
    }

    function toggleTheme() {
        const currentTheme = document.documentElement.getAttribute("data-theme") || "light";
        const newTheme = currentTheme === "dark" ? "light" : "dark";
        applyTheme(newTheme, true);
    }

    // Apply initial theme
    const activeTheme = getPreferredTheme();
    applyTheme(activeTheme);

    // Event listeners
    themeToggleButtons.forEach((button) => {
        button.addEventListener("click", toggleTheme);
    });

    // Listen for system preference changes
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
        if (!localStorage.getItem("theme")) {
            applyTheme(e.matches ? "dark" : "light");
        }
    });
}

/* --------------------------------------------------------------------------
   2. DYNAMIC COPYRIGHT YEAR
   -------------------------------------------------------------------------- */
function initDynamicYear() {
    const yearElements = document.querySelectorAll("#year");
    const currentYear = new Date().getFullYear();

    yearElements.forEach((element) => {
        element.textContent = currentYear;
    });
}

/* --------------------------------------------------------------------------
   3. CUSTOM VERTICAL SCROLL INDICATOR
   -------------------------------------------------------------------------- */
function initScrollIndicator() {
    const scrollProgress = document.querySelector(".scroll-progress");
    const scrollMarker = document.querySelector(".scroll-marker");
    if (!scrollProgress || !scrollMarker) return;

    let isTicking = false;

    function updateScroll() {
        const scrollTop = window.scrollY || document.documentElement.scrollTop;
        const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;

        if (scrollHeight <= 0) {
            scrollProgress.style.height = "0%";
            scrollMarker.style.top = "0%";
            isTicking = false;
            return;
        }

        const rawPercent = (scrollTop / scrollHeight) * 100;
        const progressPercent = Math.min(Math.max(rawPercent, 0), 100);

        scrollProgress.style.height = `${progressPercent}%`;
        scrollMarker.style.top = `${progressPercent}%`;

        isTicking = false;
    }

    window.addEventListener("scroll", () => {
        if (!isTicking) {
            window.requestAnimationFrame(updateScroll);
            isTicking = true;
        }
    }, { passive: true });

    // Initial calculation
    updateScroll();
}

/* --------------------------------------------------------------------------
   4. HERO TITLE TYPEWRITING EFFECT (index.html)
   -------------------------------------------------------------------------- */
function initHeroTitleTyping() {
    const titleElement = document.getElementById("changing-title");
    if (!titleElement) return;

    const titles = [
        "AI Builder",
        "Product Builder",
        "UI & UX Designer",
        "Front-End Developer"
    ];

    let titleIndex = 0;
    let charIndex = 0;
    let isDeleting = false;
    const typeSpeed = 100;
    const deleteSpeed = 50;
    const pauseDelay = 1800;

    function typeEffect() {
        const currentTitle = titles[titleIndex];

        if (isDeleting) {
            titleElement.textContent = currentTitle.substring(0, charIndex - 1);
            charIndex--;
        } else {
            titleElement.textContent = currentTitle.substring(0, charIndex + 1);
            charIndex++;
        }

        if (!isDeleting && charIndex === currentTitle.length) {
            setTimeout(() => {
                isDeleting = true;
                typeEffect();
            }, pauseDelay);
            return;
        }

        if (isDeleting && charIndex === 0) {
            isDeleting = false;
            titleIndex = (titleIndex + 1) % titles.length;
            setTimeout(typeEffect, 300);
            return;
        }

        const nextSpeed = isDeleting ? deleteSpeed : typeSpeed;
        setTimeout(typeEffect, nextSpeed);
    }

    typeEffect();
}

/* --------------------------------------------------------------------------
   5. CAESIO 3D EYE GAZE TRACKING (index.html)
   -------------------------------------------------------------------------- */
function initCaesioEyes() {
    const caesioEyes = document.getElementById("caesio-eyes");
    const eyes = document.querySelectorAll(".eye");
    if (!caesioEyes || !eyes.length) return;

    function updateGaze(clientX, clientY) {
        eyes.forEach((eye) => {
            const iris = eye.querySelector(".iris");
            if (!iris) return;

            const rect = eye.getBoundingClientRect();
            const eyeCenterX = rect.left + rect.width / 2;
            const eyeCenterY = rect.top + rect.height / 2;

            const deltaX = clientX - eyeCenterX;
            const deltaY = clientY - eyeCenterY;
            const distance = Math.hypot(deltaX, deltaY);

            const maxDistance = 16;
            const angle = Math.atan2(deltaY, deltaX);
            const moveDistance = Math.min(distance * 0.08, maxDistance);

            const moveX = Math.cos(angle) * moveDistance;
            const moveY = Math.sin(angle) * moveDistance;

            iris.style.transform = `translate(calc(-50% + ${moveX}px), calc(-50% + ${moveY}px))`;
        });
    }

    window.addEventListener("mousemove", (e) => {
        updateGaze(e.clientX, e.clientY);
    }, { passive: true });

    window.addEventListener("touchmove", (e) => {
        if (e.touches.length > 0) {
            updateGaze(e.touches[0].clientX, e.touches[0].clientY);
        }
    }, { passive: true });
}

/* --------------------------------------------------------------------------
   6. CAESIO AI CHAT INTEGRATION (index.html & chat.html)
   -------------------------------------------------------------------------- */
function initCaesioChat() {
    // 1. Homepage Hero Search Box (index.html)
    const heroInput = document.getElementById("question");
    const heroAskButton = document.getElementById("ask-button");

    if (heroInput && heroAskButton) {
        function handleHeroSubmit() {
            const question = heroInput.value.trim();
            if (question && typeof CaesioChat !== "undefined") {
                CaesioChat.addUserMessage(question);
            }
            window.location.href = "chat.html";
        }

        heroAskButton.addEventListener("click", handleHeroSubmit);
        heroInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                handleHeroSubmit();
            }
        });
    }

    // 2. Dedicated AI Chat Page (chat.html)
    if (typeof CaesioChat !== "undefined") {
        CaesioChat.init();
    }
}

/* --------------------------------------------------------------------------
   7. AURORA BACKGROUND PARALLAX
   -------------------------------------------------------------------------- */
function initAuroraParallax() {
    const blobs = document.querySelectorAll(".blob");
    if (!blobs.length) return;

    let isMoving = false;

    window.addEventListener("mousemove", (event) => {
        if (isMoving) return;
        isMoving = true;

        window.requestAnimationFrame(() => {
            const x = (event.clientX / window.innerWidth - 0.5);
            const y = (event.clientY / window.innerHeight - 0.5);

            blobs.forEach((blob, index) => {
                const strength = 20 + index * 8;
                const moveX = x * strength;
                const moveY = y * strength;
                blob.style.transform = `translate(${moveX}px, ${moveY}px)`;
            });

            isMoving = false;
        });
    }, { passive: true });
}

/* --------------------------------------------------------------------------
   8. RESUME MODAL HANDLER
   -------------------------------------------------------------------------- */
function initResumeModal() {
    const resumeButton = document.getElementById("resume-button");
    const resumeModal = document.getElementById("resume-modal");
    const resumeClose = document.getElementById("resume-close");
    const resumeBackdrop = document.getElementById("resume-backdrop");
    const resumeOptions = document.querySelectorAll(".resume-option");
    if (!resumeModal) return;

    const resumeFiles = {
        ai: "assets/resume.pdf",
        frontend: "assets/resume.pdf",
        uiux: "assets/resume.pdf",
        product: "assets/resume.pdf"
    };

    function openModal() {
        resumeModal.classList.add("open");
        resumeModal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        resumeClose?.focus();
    }

    function closeModal() {
        resumeModal.classList.remove("open");
        resumeModal.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
    }

    resumeButton?.addEventListener("click", openModal);
    resumeClose?.addEventListener("click", closeModal);
    resumeBackdrop?.addEventListener("click", closeModal);

    resumeOptions.forEach((option) => {
        option.addEventListener("click", () => {
            const profile = option.dataset.resume;
            const file = resumeFiles[profile] || "assets/resume.pdf";

            const downloadLink = document.createElement("a");
            downloadLink.href = file;
            downloadLink.download = "";
            downloadLink.target = "_blank";
            document.body.appendChild(downloadLink);
            downloadLink.click();
            downloadLink.remove();

            closeModal();
        });
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && resumeModal.classList.contains("open")) {
            closeModal();
        }
    });
}

/* --------------------------------------------------------------------------
   9. COPY EMAIL TO CLIPBOARD
   -------------------------------------------------------------------------- */
function initCopyEmail() {
    const copyEmailButton = document.getElementById("copy-email-button");
    if (!copyEmailButton) return;

    copyEmailButton.addEventListener("click", async () => {
        const email = "amhirdaykapil@gmail.com";

        try {
            if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
            await navigator.clipboard.writeText(email);
            const buttonText = copyEmailButton.querySelector(".email-button-text");
            if (buttonText) {
                buttonText.innerHTML = 'Copied! <span class="copy-tick">✓</span>';
                copyEmailButton.classList.add("copied");

                setTimeout(() => {
                    buttonText.textContent = "Email me →";
                    copyEmailButton.classList.remove("copied");
                }, 2000);
            }
        } catch (error) {
            console.error("Failed to copy email:", error);
            // Fallback: open the visitor's mail client instead of silently doing nothing
            window.location.href = `mailto:${email}`;
        }
    });
}

/* --------------------------------------------------------------------------
   10. CONTACT FORM FEEDBACK
   -------------------------------------------------------------------------- */
function initContactForm() {
    const contactForm = document.getElementById("contact-form");
    if (!contactForm) return;

    contactForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const note = document.getElementById("form-note");

        if (!contactForm.checkValidity()) {
            contactForm.reportValidity();
            if (note) {
                note.textContent = "Please fill in your name, a valid email and a message.";
                note.style.color = "#ef4444";
            }
            return;
        }

        // No backend: hand the message to the visitor's mail client so it isn't silently dropped
        const data = new FormData(contactForm);
        const subject = `Portfolio message from ${data.get("name")}`;
        const body = `${data.get("message")}

From: ${data.get("name")} <${data.get("email")}>`;
        window.location.href = `mailto:amhirdaykapil@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

        if (note) {
            note.textContent = "Thanks! Your mail app should open with the message ready to send.";
            note.style.color = "#22c55e";
        }
        contactForm.reset();
    });
}

/* --------------------------------------------------------------------------
   11. CAESIO FLOATING ASSISTANT WIDGET LINK
   -------------------------------------------------------------------------- */
function initCaesioWidget() {
    // Floating assistant button links directly to chat.html across all portfolio pages
    const widget = document.getElementById("caesio-widget");
    if (!widget) return;
}

/* --------------------------------------------------------------------------
   12. CERTIFICATE VIEWER (certificates.html)
   Click a scattered card: it flies to the center and grows into one big card
   with all the details. Click the big card to flip it and see the certificate.
   -------------------------------------------------------------------------- */
function initCertificateViewer() {
    const cards = document.querySelectorAll(".certificate-stack .certificate-card");
    if (!cards.length) return;

    // These animations always play, even when the operating system asks for
    // reduced motion: they're short, started by the visitor and central to the page.
    const EASE = "cubic-bezier(.22, 1, .36, 1)";
    const OPEN_MS = 620;
    const CLOSE_MS = 500;
    const CERT_RATIO = 1.45; // landscape certificate shape (width / height)

    let viewer = null;   // the open overlay
    let active = null;   // the scattered card that was clicked
    let isAnimating = false;

    const text = (card, selector) => card.querySelector(selector)?.textContent.trim() || "";

    function el(tag, className, content) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (content !== undefined) node.textContent = content;
        return node;
    }

    /** Current on-screen rotation and scale of an element. */
    function currentTransform(node) {
        const t = getComputedStyle(node).transform;
        if (!t || t === "none") return { rot: 0, scale: 1 };
        const m = new DOMMatrixReadOnly(t);
        return { rot: Math.atan2(m.b, m.a) * 180 / Math.PI, scale: Math.hypot(m.a, m.b) };
    }

    /** Size and position of the big card for the current window. */
    function layout(card) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let boxW;
        let boxH;

        if (vw >= 700) {
            const areaW = Math.min(vw - 96, 980);
            const areaH = Math.min(vh - 96, 700);
            boxW = Math.min(areaW, areaH * CERT_RATIO);
            boxH = boxW / CERT_RATIO;
        } else {
            // Phones: taller card so the details fit; it scrolls if needed
            boxW = vw - 32;
            boxH = Math.min(vh - 48, 600);
        }

        return {
            w: card.offsetWidth,
            h: card.offsetHeight,
            boxW,
            boxH,
            cx: vw / 2,
            cy: vh / 2
        };
    }

    function place(flipper, pos) {
        flipper.style.width = `${pos.boxW}px`;
        flipper.style.height = `${pos.boxH}px`;
        flipper.style.left = `${pos.cx - pos.boxW / 2}px`;
        flipper.style.top = `${pos.cy - pos.boxH / 2}px`;

        // The copy of the small card that fades out during the flight
        const ghost = flipper.querySelector(".cert-viewer__ghost");
        ghost.style.width = `${pos.w}px`;
        ghost.style.height = `${pos.h}px`;
        ghost.style.setProperty("--ghost-scale", pos.boxW / pos.w);
    }

    function flipBadge(label) {
        const badge = el("span", "cert-viewer__badge");
        badge.appendChild(el("span", "cert-viewer__badge-icon", "↻")).setAttribute("aria-hidden", "true");
        badge.append(label);
        return badge;
    }

    /** Front of the big card: every detail of the certificate. */
    function buildDetails(card) {
        const d = card.dataset;
        const details = el("div", "cert-viewer__details");

        const logo = el("div", "cert-viewer__logo", text(card, ".certificate-logo"));
        logo.setAttribute("aria-hidden", "true");
        details.appendChild(logo);

        details.appendChild(el("span", "cert-viewer__provider", text(card, ".certificate-provider")));
        const title = el("h2", "cert-viewer__title", text(card, "h3"));
        title.id = "cert-viewer-title";
        details.appendChild(title);
        details.appendChild(el("p", "cert-viewer__type", text(card, ".certificate-content p")));

        if (d.description) {
            details.appendChild(el("p", "cert-viewer__description", d.description));
        }

        const facts = [
            ["Issued by", d.issuer || text(card, ".certificate-provider")],
            ["Issued", d.issued || text(card, ".certificate-date")],
            ["Credential ID", d.credential || ""]
        ].filter(([, value]) => value);
        const dl = el("dl", "cert-viewer__facts");
        facts.forEach(([key, value]) => {
            const item = el("div");
            item.append(el("dt", "", key), el("dd", "", value));
            dl.appendChild(item);
        });
        details.appendChild(dl);

        const skills = [...card.querySelectorAll(".certificate-tags span")].map((s) => s.textContent.trim());
        if (skills.length) {
            const list = el("div", "cert-viewer__skills");
            skills.forEach((skill) => list.appendChild(el("span", "", skill)));
            details.appendChild(list);
        }

        const actions = el("div", "cert-viewer__actions");
        if (d.url) {
            const verify = el("a", "", "Verify credential ↗");
            Object.assign(verify, { href: d.url, target: "_blank", rel: "noopener noreferrer" });
            actions.appendChild(verify);
        }
        if (d.image) {
            const full = el("a", d.url ? "secondary" : "", "Open full size ↗");
            Object.assign(full, { href: d.image, target: "_blank", rel: "noopener" });
            actions.appendChild(full);
        }
        if (actions.children.length) details.appendChild(actions);

        return details;
    }

    function buildFlipper(card) {
        const flipper = el("div", "cert-viewer__flipper");
        flipper.tabIndex = 0;
        flipper.setAttribute("role", "button");
        flipper.setAttribute("aria-label", "Flip to see the certificate");

        const inner = el("div", "cert-viewer__inner");

        // Front: details, plus a fading copy of the small card for the flight
        const front = el("div", "cert-viewer__face cert-viewer__front");
        const ghost = card.cloneNode(true);
        ghost.className = "certificate-card cert-viewer__ghost";
        ["tabindex", "role", "aria-haspopup", "aria-label", "style"].forEach((attr) => ghost.removeAttribute(attr));
        ghost.setAttribute("aria-hidden", "true");
        front.append(buildDetails(card), ghost, flipBadge("Flip to see certificate"));

        // Back: the certificate itself
        const back = el("div", "cert-viewer__face cert-viewer__back");
        if (card.dataset.image) {
            const img = el("img");
            img.src = card.dataset.image;
            img.alt = `${text(card, "h3")} certificate`;
            back.appendChild(img);
        } else {
            back.innerHTML = '<div class="cert-viewer__placeholder"><span aria-hidden="true">📜</span>Certificate image coming soon</div>';
        }
        back.appendChild(flipBadge("Flip back"));

        inner.append(front, back);

        // Close button sits outside the flipping part, so it shows on both sides
        const close = el("button", "cert-viewer__close", "×");
        close.type = "button";
        close.setAttribute("aria-label", "Close certificate");
        close.addEventListener("click", (e) => {
            e.stopPropagation();
            closeViewer();
        });

        flipper.append(inner, close);

        const flip = () => {
            if (isAnimating) return;
            const flipped = viewer.classList.toggle("is-flipped");
            flipper.setAttribute("aria-label", flipped ? "Flip back to the details" : "Flip to see the certificate");
        };
        flipper.addEventListener("click", (e) => {
            if (e.target.closest("a, button")) return; // links and close don't flip
            flip();
        });
        flipper.addEventListener("keydown", (e) => {
            if (e.target === flipper && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                flip();
            }
        });
        return flipper;
    }

    function openViewer(card) {
        if (viewer || isAnimating) return;
        isAnimating = true;
        active = card;

        const start = card.getBoundingClientRect();
        const startT = currentTransform(card);

        viewer = el("div", "cert-viewer");
        viewer.setAttribute("role", "dialog");
        viewer.setAttribute("aria-modal", "true");
        viewer.setAttribute("aria-labelledby", "cert-viewer-title");

        const backdrop = el("div", "cert-viewer__backdrop");
        backdrop.addEventListener("click", closeViewer);

        const flipper = buildFlipper(card);
        viewer.append(backdrop, flipper);
        document.body.appendChild(viewer);
        document.body.style.overflow = "hidden";

        const pos = layout(card);
        place(flipper, pos);
        card.style.visibility = "hidden";

        // Fly from the card's spot (with its tilt) to the center, growing
        const dx = start.left + start.width / 2 - pos.cx;
        const dy = start.top + start.height / 2 - pos.cy;
        const from = (pos.w / pos.boxW) * startT.scale;
        const anim = flipper.animate([
            { transform: `translate(${dx}px, ${dy}px) rotate(${startT.rot}deg) scale(${from})` },
            { transform: "translate(0, 0) rotate(0deg) scale(1)" }
        ], { duration: OPEN_MS, easing: EASE });

        // The small card's look fades into the full details
        flipper.querySelector(".cert-viewer__ghost").animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: OPEN_MS * 0.55, easing: "ease-out", fill: "forwards" }
        );
        flipper.querySelector(".cert-viewer__details").animate(
            [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }],
            { duration: OPEN_MS, easing: "ease-out" }
        );

        requestAnimationFrame(() => viewer.classList.add("is-open"));
        anim.onfinish = () => {
            isAnimating = false;
            flipper.focus({ preventScroll: true });
        };
    }

    function closeViewer() {
        if (!viewer || isAnimating) return;
        isAnimating = true;

        const flipper = viewer.querySelector(".cert-viewer__flipper");
        const card = active;
        const pos = layout(card);
        const end = card.getBoundingClientRect();
        const restRot = parseFloat(getComputedStyle(card).getPropertyValue("--rot")) || 0;

        viewer.classList.remove("is-open", "is-flipped");

        flipper.querySelector(".cert-viewer__ghost").animate(
            [{ opacity: 0 }, { opacity: 1 }],
            { duration: CLOSE_MS * 0.6, easing: "ease-in", fill: "forwards" }
        );
        flipper.querySelector(".cert-viewer__details").animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: CLOSE_MS * 0.4, easing: "ease-in", fill: "forwards" }
        );

        const dx = end.left + end.width / 2 - pos.cx;
        const dy = end.top + end.height / 2 - pos.cy;
        const anim = flipper.animate([
            { transform: "translate(0, 0) rotate(0deg) scale(1)" },
            { transform: `translate(${dx}px, ${dy}px) rotate(${restRot}deg) scale(${pos.w / pos.boxW})` }
        ], { duration: CLOSE_MS, easing: EASE, fill: "forwards" });

        anim.onfinish = () => {
            card.style.visibility = "";
            viewer.remove();
            viewer = null;
            active = null;
            isAnimating = false;
            document.body.style.overflow = "";
            card.focus({ preventScroll: true });
        };
    }

    cards.forEach((card) => {
        card.setAttribute("aria-label", `${text(card, "h3")}: open certificate details`);
        card.addEventListener("click", () => openViewer(card));
        card.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openViewer(card);
            }
        });
    });

    document.addEventListener("keydown", (e) => {
        if (!viewer) return;
        if (e.key === "Escape") {
            closeViewer();
        } else if (e.key === "Tab") {
            // Keep keyboard focus inside the viewer
            const focusables = [...viewer.querySelectorAll('[tabindex="0"], button, a[href]')];
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });

    window.addEventListener("resize", () => {
        if (!viewer || isAnimating) return;
        place(viewer.querySelector(".cert-viewer__flipper"), layout(active));
    });
}
