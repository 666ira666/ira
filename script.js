/* =========================
   STATE
   ========================= */
let hasEnteredChat = false;
let hasSyncedTime = false;
let pendingTrack = null;
let username = "";

/* =========================
   MESSAGE SANITIZER
   ========================= */
function sanitizeMessage(text) {
  // Trim
  text = text.trim();

  // Block empty
  if (!text) return null;

  // Max length (hard limit)
  if (text.length > 200) {
    text = text.slice(0, 200);
  }

  // ❌ Block links
  if (/(https?:\/\/|www\.)/gi.test(text)) return null;

  // ❌ Block HTML
  if (/<\/?[a-z][\s\S]*>/i.test(text)) return null;

  // ❌ Remove invisible characters
  text = text.replace(/[\u200B-\u200D\uFEFF]/g, "");

  // ❌ Limit excessive newlines
  text = text.replace(/\n{3,}/g, "\n\n");

  // ❌ Normalize weird combining chars
  return text.normalize("NFKC");
}

/* =========================
   FIREBASE CONFIG
   ========================= */
const firebaseConfig = {
  apiKey: "AIzaSyCw8szPaXrxGji5e6Wngc9qKVEAFrlJR_8",
  authDomain: "ira-live-demo.firebaseapp.com",
  projectId: "ira-live-demo",
  storageBucket: "ira-live-demo.firebasestorage.app",
  messagingSenderId: "358666048081",
  appId: "1:358666048081:web:462db3d081e3c9a4949e70"
};

firebase.initializeApp(firebaseConfig);

const db = firebase.firestore();
const auth = firebase.auth();

/* =========================
   SESSION ID (SAFE)
   ========================= */
const sessionId =
  (crypto.randomUUID && crypto.randomUUID()) ||
  Math.random().toString(36).slice(2);

/* =========================
   USER COLOR SYSTEM
   ========================= */
const USER_COLORS = [
  "#c77dff", "#ff7ad9", "#7df9ff", "#7cff7a",
  "#ffd36e", "#ff8f8f", "#7aa2ff", "#ffb86b"
];

function getUserColor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return USER_COLORS[Math.abs(hash) % USER_COLORS.length];
}
function formatTime(timestamp) {
  if (!timestamp) return "";
  const date = timestamp.toDate();
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}


/* =========================
   DOM READY
   ========================= */
document.addEventListener("DOMContentLoaded", () => {


  /* =========================
     DOM REFERENCES
     ========================= */
  const overlay = document.getElementById("usernameOverlay");
  const chat = document.getElementById("chatWrapper");
  const chatBox = document.getElementById("chatBox");
  const typing = document.getElementById("typingIndicator");


  const input = document.getElementById("messageInput");
    /* =========================
     INPUT FOCUS STATE (SAFER THAN :has)
     ========================= */
  input.addEventListener("focus", () => {
    chat.classList.add("focused");
  });

  input.addEventListener("blur", () => {
    chat.classList.remove("focused");
  });

  /* =========================
   TYPING INDICATOR (SEND)
   ========================= */
let typingTimeout = null;
const typingRef = db.collection("typing").doc(sessionId);

input.addEventListener("input", () => {
	if (!username || !input.value.trim()) return;



  typingRef.set({
    user: username,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  });

  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    typingRef.delete().catch(() => {});
  }, 1500);
});

  const usernameInput = document.getElementById("usernameInput");
async function isUsernameTaken(name) {
  const nameLower = name.toLowerCase();

  const snap = await db
    .collection("onlineUsers")
    .where("nameLower", "==", nameLower)
    .get();

  return !snap.empty;
}



  const enterBtn = document.getElementById("enterBtn");
  const googleBtn = document.getElementById("googleBtn");
  const sendBtn = document.getElementById("sendBtn");
function glowSend() {
  sendBtn.classList.remove("glow"); // reset for rapid sends
  void sendBtn.offsetWidth;         // force reflow
  sendBtn.classList.add("glow");
}

  const focusBtn = document.getElementById("focusBtn");
  const restoreBtn = document.getElementById("restoreChatBtn");
  const signOutBtn = document.getElementById("signOutBtn");

  const onlineText = document.querySelector(".online-text");
  const onlinePopup = document.getElementById("onlineUsersPopup");
const onlineList = document.getElementById("onlineUsersList");
const onlineUsersBar = document.getElementById("onlineUsers");


  /* =========================
     AUDIO / MUSIC
     ========================= */
  const audio = document.getElementById("musicPlayer");
  const progress = document.querySelector(".track-progress");
  const trackNameEl = document.getElementById("trackName");

  const musicRef = db.collection("music").doc("current");

  /* =========================
     AUTH AUTO-RESTORE
     ========================= */
  auth.onAuthStateChanged(user => {
    if (!user) return;

    username = user.displayName || "Google User";
    localStorage.setItem("ira_username", username);

    registerOnlineUser({
  name: username,
  nameLower: username.toLowerCase(),
  uid: user.uid,
  provider: "google",
  photoURL: user.photoURL
});


    enterChat();
  });

  /* =========================
     MUSIC SYNC
     ========================= */
  musicRef.onSnapshot(doc => {
    if (!doc.exists) return;

    const { title, url, startedAt } = doc.data();
    if (!title || !url || !startedAt) return;

    trackNameEl.textContent = title;
    pendingTrack = { url, startedAt };

    tryStartMusic();
  });

  function tryStartMusic() {
    if (!hasEnteredChat || !pendingTrack || hasSyncedTime) return;

    const { url, startedAt } = pendingTrack;

    audio.src = url;
    audio.loop = true;

audio.onloadedmetadata = () => {
  const elapsed =
    (Date.now() - startedAt.toDate().getTime()) / 1000;

  const safeTime = elapsed % audio.duration;

  audio.currentTime = safeTime;

  audio.loop = true; // 🔥 set AFTER metadata
  audio.play().catch(() => {});
};
audio.addEventListener("ended", () => {
  audio.currentTime = 0;
  audio.play().catch(() => {});
});
audio.addEventListener("play", () => {
  document.getElementById("nowPlaying").classList.add("playing");
});

  }

  /* =========================
     PROGRESS BAR
     ========================= */
  function animateProgress() {
    if (audio.duration) {
      progress.style.width =
        (audio.currentTime / audio.duration) * 100 + "%";
    }
    requestAnimationFrame(animateProgress);
  }

  audio.addEventListener("play", animateProgress);

  /* =========================
     ONLINE USERS
     ========================= */
db.collection("onlineUsers").onSnapshot(snapshot => {
  onlineText.textContent = `${snapshot.size} online`;

  onlineList.innerHTML = "";

  snapshot.forEach(doc => {
    const data = doc.data();

    const div = document.createElement("div");
    div.className = "online-user";

div.innerHTML = `
  <span class="online-dot"></span>
  <span class="online-name ${data.provider === "google" ? "verified-user" : ""}">
    ${data.name}
${data.provider === "google" ? `
  <svg class="verified-diamond" viewBox="0 0 24 24" aria-hidden="true">
    <polygon
  points="12 2 22 12 12 22 2 12"
  fill="currentColor"
/>

  </svg>
` : ""}
  </span>
`;



    onlineList.appendChild(div);
  });
});

document.addEventListener("click", e => {
  if (
    !onlinePopup.contains(e.target) &&
    !onlineUsersBar.contains(e.target)
  ) {
    onlinePopup.classList.add("hidden");
    onlineText.textContent = `${onlineList.children.length} online`;
    onlineText.style.opacity = "1";
  }
});


onlineUsersBar.addEventListener("click", e => {
  e.stopPropagation();

  const isHidden = onlinePopup.classList.toggle("hidden");

  if (isHidden) {
    // popup closed
    onlineText.textContent = `${onlineList.children.length} online`;
    onlineText.style.opacity = "1";
  } else {
    // popup open
    onlineText.textContent = "Online users";
    onlineText.style.opacity = "1";
  }
});


  /* =========================
     ENTER CHAT
     ========================= */
  function enterChat() {
    overlay.style.display = "none";
    chat.classList.add("active");
    document.body.classList.add("entered");

    hasEnteredChat = true;
    input.focus();
    tryStartMusic();
  }

  /* =========================
     PRESENCE
     ========================= */
function registerOnlineUser(data) {
  const ref = db.collection("onlineUsers").doc(sessionId);

  ref.set({
    ...data,
    joinedAt: firebase.firestore.FieldValue.serverTimestamp()
  });

  const heartbeat = setInterval(() => {
    ref.update({
      lastActive: firebase.firestore.FieldValue.serverTimestamp()
    });
  }, 30000);

  window.addEventListener("beforeunload", () => {
    clearInterval(heartbeat);
    ref.delete();
    db.collection("typing").doc(sessionId).delete();
  });
}

  /* =========================
     GUEST LOGIN
     ========================= */
enterBtn.onclick = async () => {
  const name = usernameInput.value.trim();
  if (!name) return alert("Enter a username");

  const taken = await isUsernameTaken(name);
  if (taken) {
    alert("Username already taken");
    return;
  }

  username = name;
  localStorage.setItem("ira_username", username);

  registerOnlineUser({
    name: username,
    nameLower: username.toLowerCase(),
    provider: "guest"
  });

  enterChat();
};



  /* =========================
     GOOGLE LOGIN
     ========================= */
  googleBtn.onclick = async () => {
    try {
      const provider = new firebase.auth.GoogleAuthProvider();
      const result = await auth.signInWithPopup(provider);

      username = result.user.displayName || "Google User";
      localStorage.setItem("ira_username", username);
    } catch (err) {
      console.error(err);
      alert("Google sign-in failed");
    }
  };

  /* =========================
     INPUT PROTECTION
     ========================= */
  input.addEventListener("paste", e => {
    e.preventDefault();
    const text =
      (e.clipboardData || window.clipboardData).getData("text");
    input.value += text;
  });

  /* =========================
     SEND MESSAGE
     ========================= */
let sending = false;

function sendMessage() {
  if (sending) return;

  const clean = sanitizeMessage(input.value);
  if (!clean) {
    input.value = "";
    return;
  }

  sending = true;

  const chatInput = document.querySelector(".chatInput");
  chatInput.classList.add("sent");
  setTimeout(() => chatInput.classList.remove("sent"), 350);

  glowSend();

  db.collection("messages")
    .add({
      user: username,
      text: clean,
      provider: auth.currentUser ? "google" : "guest",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    })
    .finally(() => {
      sending = false;
    });

  input.value = "";
}
// ✅ SEND BUTTON + ENTER KEY (ONLY ONCE)
sendBtn.onclick = sendMessage;

input.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    sendMessage();
  }
});

/* =========================
   RECEIVE MESSAGES
   ========================= */
db.collection("messages")
  .orderBy("createdAt")
  .onSnapshot(snapshot => {
    snapshot.docChanges().forEach(change => {

      // MESSAGE ADDED
      if (change.type === "added") {
  const msg = change.doc.data();
  const div = document.createElement("div");

  div.dataset.id = change.doc.id;
  div.className = `message ${msg.user === username ? "me" : ""}`;
  div.style.setProperty("--user-color", getUserColor(msg.user));

// User line
const userDiv = document.createElement("div");
userDiv.className = `user ${msg.provider === "google" ? "verified-user" : ""}`;
userDiv.textContent = msg.user;

if (msg.provider === "google") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.classList.add("verified-diamond");

  const polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  polygon.setAttribute("points", "12 2 22 12 12 22 2 12");
  polygon.setAttribute("fill", "currentColor");

  svg.appendChild(polygon);
  userDiv.appendChild(svg);
}

// Message text (MOST IMPORTANT PART)
const textDiv = document.createElement("div");
textDiv.className = "text";
textDiv.textContent = msg.text; // 🔒 SAFE

// Time
const timeDiv = document.createElement("div");
timeDiv.className = "time";
timeDiv.textContent = msg.createdAt
  ? formatTime(msg.createdAt)
  : "Sending…";

// Append
div.appendChild(userDiv);
div.appendChild(textDiv);
div.appendChild(timeDiv);


  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

	


      // MESSAGE MODIFIED (timestamp arrives)
      if (change.type === "modified") {
        const msg = change.doc.data();
      const el = document.querySelector(
  `.message[data-id="${change.doc.id}"]`
);


        if (!el) return;

        const timeEl = el.querySelector(".time");
        if (timeEl && msg.createdAt) {
          timeEl.textContent = formatTime(msg.createdAt);
        }
      }

    });
  });

/* =========================
   TYPING INDICATOR (RECEIVE)
   ========================= */
db.collection("typing").onSnapshot(snapshot => {
  const typers = [];
  const now = Date.now();

  snapshot.forEach(doc => {
    const data = doc.data();

    // 🔒 Absolute safety checks
    if (!data || !data.user || !data.updatedAt) return;
    if (data.user === username) return;

    let updatedTime;
    try {
      updatedTime = data.updatedAt.toDate().getTime();
    } catch {
      return;
    }

    // ⏱️ Ignore stale typing (> 3 seconds)
    if (now - updatedTime > 3000) return;

    typers.push(data.user);
  });

  // 🔄 UI RESET FIRST (prevents ghost text)
  typing.classList.remove("typing");
  typing.textContent = "";

  if (typers.length === 0) return;

  if (typers.length === 1) {
    typing.textContent = `${typers[0]} is typing…`;
  } else if (typers.length === 2) {
    typing.textContent = `${typers[0]}, ${typers[1]} are typing…`;
  } else {
    typing.textContent = `${typers.length} people are typing…`;
  }

  typing.classList.add("typing");
});




  /* =========================
     SIGN OUT
     ========================= */
  signOutBtn.onclick = async () => {
    try {
      await db.collection("onlineUsers").doc(sessionId).delete();
    } catch {}

    db.collection("typing").doc(sessionId).delete().catch(() => {});
typingRef.delete().catch(() => {});


    localStorage.removeItem("ira_username");
    username = "";
    hasEnteredChat = false;
    hasSyncedTime = false;
    pendingTrack = null;

    audio.pause();
    audio.currentTime = 0;

    if (auth.currentUser) {
      await auth.signOut();
    }

    chat.classList.remove("active");
    document.body.classList.remove("entered", "focus");
    overlay.style.display = "flex";
  };

  /* =========================
     FOCUS MODE
     ========================= */
  focusBtn.onclick = () => {
    document.body.classList.add("focus");
  };

  restoreBtn.onclick = () => {
    document.body.classList.remove("focus");
  };

});
const cursorGlow = document.getElementById("cursorGlow");

document.addEventListener("mousemove", e => {
  cursorGlow.style.top = e.clientY + "px";
  cursorGlow.style.left = e.clientX + "px";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then(reg => {
        console.log("✅ Service Worker registered:", reg.scope);
      })
      .catch(err => {
        console.error("❌ Service Worker failed:", err);
      });
  });
}
let startX = 0;
let startY = 0;

document.addEventListener("touchstart", (e) => {
  if (!e.touches || e.touches.length !== 1) return;
  startX = e.touches[0].clientX;
  startY = e.touches[0].clientY;
}, { passive: true });

document.addEventListener("touchmove", (e) => {
  if (!e.touches || e.touches.length !== 1) return;

  const dx = Math.abs(e.touches[0].clientX - startX);
  const dy = Math.abs(e.touches[0].clientY - startY);

  // If horizontal movement is stronger → block it
  if (dx > dy) {
    e.preventDefault();
  }
}, { passive: false });
