const DB_URL = "https://chatpro-23332-default-rtdb.asia-southeast1.firebasedatabase.app/rubiksrpg/users";

// --- Game State ---
let gameState = {
    username: null,
    passwordHash: null,
    data: {
        media: 0,
        hp: 100,
        maxHp: 100,
        currentLevel: 0,
        islands: []
    }
};

const ELEMENTS = {
    screens: {
        login: document.getElementById('login-screen'),
        game: document.getElementById('game-screen')
    },
    inputs: {
        user: document.getElementById('username'),
        pass: document.getElementById('password'),
        media: document.getElementById('media-stat')
    },
    btn: {
        start: document.getElementById('btn-start'),
        save: document.getElementById('btn-save')
    },
    display: {
        name: document.getElementById('player-name'),
        media: document.getElementById('player-media'),
        hp: document.getElementById('player-hp'),
        islands: document.getElementById('islands-container'),
        loading: document.getElementById('loading-msg')
    },
    modal: {
        self: document.getElementById('event-modal'),
        title: document.getElementById('event-title'),
        desc: document.getElementById('event-description'),
        visual: document.getElementById('event-visual'),
        actions: document.getElementById('event-actions')
    }
};

// --- Utilities ---

async function hashPassword(pwd) {
    const encoder = new TextEncoder();
    const data = encoder.encode(pwd);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function showToast(msg, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.style.cssText = `
        position: fixed; bottom: 20px; right: 20px;
        background: ${type === 'error' ? '#b90000' : '#00E676'};
        color: white; padding: 10px 20px; border-radius: 8px;
        box-shadow: 0 5px 15px rgba(0,0,0,0.3); z-index: 1000;
        animation: slideIn 0.3s ease-out;
    `;
    toast.innerText = msg;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 500);
    }, 3000);
}

// --- API Interaction ---

async function handleLogin() {
    const username = ELEMENTS.inputs.user.value.trim();
    const password = ELEMENTS.inputs.pass.value.trim();
    const media = parseFloat(ELEMENTS.inputs.media.value);

    if (!username || !password) {
        showToast("Por favor ingresa usuario y contraseña", "error");
        return;
    }

    ELEMENTS.btn.start.disabled = true;
    ELEMENTS.display.loading.classList.remove('hidden');

    try {
        const pwdHash = await hashPassword(password);

        // Fetch user data
        const res = await fetch(`${DB_URL}/${username}.json`);
        const userData = await res.json();

        if (userData) {
            // User exists, check password
            if (userData.passwordHash === pwdHash) {
                showToast(`¡Bienvenido de nuevo, ${username}!`);
                loadGameState(username, pwdHash, userData.gameState);
            } else {
                showToast("Contraseña incorrecta", "error");
                ELEMENTS.btn.start.disabled = false;
                ELEMENTS.display.loading.classList.add('hidden');
            }
        } else {
            // New user
            if (!media) {
                showToast("Usuario nuevo: Ingresa tu media", "error");
                ELEMENTS.btn.start.disabled = false;
                ELEMENTS.display.loading.classList.add('hidden');
                return;
            }
            showToast("Creando nuevo perfil de Cuber...");
            const newGameData = createNewGame(media);
            // Save immediately to register
            await saveToFirebase(username, pwdHash, newGameData);
            loadGameState(username, pwdHash, newGameData);
        }

    } catch (e) {
        console.error(e);
        showToast("Error de conexión", "error");
        ELEMENTS.btn.start.disabled = false;
        ELEMENTS.display.loading.classList.add('hidden');
    }
}

async function saveToFirebase(username, pwdHash, data) {
    const payload = {
        passwordHash: pwdHash,
        gameState: data,
        lastSaved: new Date().toISOString()
    };

    await fetch(`${DB_URL}/${username}.json`, {
        method: 'PUT',
        body: JSON.stringify(payload)
    });
}

async function handleManualSave() {
    if (!gameState.username) return;
    ELEMENTS.btn.save.innerText = "Guardando...";
    try {
        await saveToFirebase(gameState.username, gameState.passwordHash, gameState.data);
        showToast("¡Partida Guardada!", "success");
    } catch (e) {
        showToast("Error al guardar", "error");
    }
    ELEMENTS.btn.save.innerText = "Guardar Progreso";
}

// --- Game Logic ---

function createNewGame(media) {
    return {
        media: media,
        hp: 100,
        maxHp: 100,
        currentIslandIndex: 0,
        islands: generatePath(10) // Start with 10 islands
    };
}

function generatePath(length) {
    const types = ['fight', 'challenge', 'rest'];
    const path = [];
    for (let i = 0; i < length; i++) {
        let type = types[Math.floor(Math.random() * types.length)];
        if (i === 0) type = 'start'; // First island is always start
        if (i === length - 1) type = 'boss'; // Last is boss

        path.push({
            id: i,
            type: type,
            completed: false,
            locked: i !== 0
        });
    }
    return path;
}

function loadGameState(user, hash, data) {
    gameState.username = user;
    gameState.passwordHash = hash;
    gameState.data = data;

    // Update UI
    ELEMENTS.display.name.innerText = user;
    ELEMENTS.display.media.innerText = data.media;
    updateHUD();
    renderIslands();

    // Switch Screens
    ELEMENTS.screens.login.classList.remove('active-screen');
    ELEMENTS.screens.login.classList.add('hidden'); // Fully hide after transition might be better, but css handles opacity

    setTimeout(() => {
        ELEMENTS.screens.game.classList.remove('hidden');
        // trigger reflow
        void ELEMENTS.screens.game.offsetWidth;
        ELEMENTS.screens.game.classList.add('active-screen');
    }, 500);
}

function updateHUD() {
    ELEMENTS.display.hp.innerText = gameState.data.hp;
}

function renderIslands() {
    const container = ELEMENTS.display.islands;
    container.innerHTML = '';

    // We render from bottom to top visually (index 0 at bottom)
    // Actually flex-col makes 0 at top. Let's reverse for visual "ascent" if we wanted, 
    // but scrolling down to progress is also fine. Let's stick to standard top-down for now (start at top).

    gameState.data.islands.forEach((island, index) => {
        const node = document.createElement('div');
        node.className = `island-node ${island.type}`;
        if (island.completed) node.classList.add('completed');
        if (index === gameState.data.currentIslandIndex) node.classList.add('current');
        if (index > gameState.data.currentIslandIndex) node.classList.add('locked'); // Lock future islands

        // Icons
        let icon = '🏝️';
        if (island.type === 'fight') icon = '⚔️';
        if (island.type === 'challenge') icon = '🧩';
        if (island.type === 'boss') icon = '👹';
        if (island.type === 'start') icon = '🏠';

        node.innerHTML = `
            <div class="island-icon">${icon}</div>
            <div class="island-label">${island.type.toUpperCase()}</div>
        `;

        node.onclick = () => handleIslandClick(index);
        container.appendChild(node);
    });

    // Auto scroll to current
    setTimeout(() => {
        const current = container.querySelector('.current');
        if (current) current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 500);
}

function handleIslandClick(index) {
    if (index > gameState.data.currentIslandIndex) {
        showToast("Isla bloqueada. Completa la anterior.", "error");
        return;
    }
    if (index < gameState.data.currentIslandIndex) {
        // Re-visiting? Maybe just ignore or show info
        return;
    }

    // Play Event
    const island = gameState.data.islands[index];
    if (!island.completed) {
        triggerEvent(island);
    }
}

function triggerEvent(island) {
    const modal = ELEMENTS.modal;
    modal.self.classList.remove('hidden');
    modal.actions.innerHTML = '';

    if (island.type === 'start') {
        modal.title.innerText = "Isla de Inicio";
        modal.desc.innerText = "Prepárate para la aventura.";
        modal.visual.innerText = "🏠";
        addActionButton("Avanzar", () => completeLevel(island));
    } else if (island.type === 'fight') {
        modal.title.innerText = "Batalla de Cubos";
        modal.desc.innerText = "Un cubo scrambleado te ataca. ¡Resuélvelo rápido!";
        modal.visual.innerText = "⚔️";
        addActionButton("Atacar (Usar Media)", () => resolveCombat(island));
    } else if (island.type === 'challenge') {
        modal.title.innerText = "Desafío de Algoritmo";
        modal.desc.innerText = "Adivina el PLL para continuar.";
        modal.visual.innerText = "🧩";
        addActionButton("Resolver T-Perm", () => resolveChallenge(island));
    } else if (island.type === 'rest') {
        modal.title.innerText = "Zona Segura";
        modal.desc.innerText = "Recuperas salud y limpias tu cubo.";
        modal.visual.innerText = "💖";
        addActionButton("Descansar", () => {
            gameState.data.hp = Math.min(gameState.data.maxHp, gameState.data.hp + 20);
            updateHUD();
            completeLevel(island);
        });
    } else if (island.type === 'boss') {
        modal.title.innerText = "BOSS: EL 21x21";
        modal.desc.innerText = "El desafío final.";
        modal.visual.innerText = "👹";
        addActionButton("LUCHAR", () => resolveCombat(island, true));
    }
}

function addActionButton(text, onClick) {
    const btn = document.createElement('button');
    btn.className = 'btn primary';
    btn.innerText = text;
    btn.onclick = onClick;
    ELEMENTS.modal.actions.appendChild(btn);
}

function resolveCombat(island, isBoss = false) {
    // Simple logic based on media
    // Lower media is better? Let's assume media is "power" for simplicity or user meant speed.
    // Usually in cubing lower is better. 
    // Let's invert it: Logic -> Damage = 100 / Media * RandomFactor

    const damageDealt = (1000 / gameState.data.media) * (Math.random() + 0.5);
    const damageTaken = isBoss ? 30 : 10;

    showToast(`Hiciste ${damageDealt.toFixed(1)} daño!`);

    // Simulate win
    setTimeout(() => {
        gameState.data.hp -= damageTaken;
        updateHUD();
        if (gameState.data.hp <= 0) {
            alert("Has sido scrambleado... Game Over (Reload to restart)");
            location.reload();
        } else {
            completeLevel(island);
        }
    }, 1000);
}

function resolveChallenge(island) {
    // 50/50 chance
    if (Math.random() > 0.3) {
        showToast("¡Algoritmo Correcto! PLL Skip.");
        completeLevel(island);
    } else {
        showToast("DNF... Perdiste vida.");
        gameState.data.hp -= 10;
        updateHUD();
        // Close modal manually to try again? Or force complete?
        // Let's just complete for flow simplicity
        completeLevel(island);
    }
}

function completeLevel(island) {
    ELEMENTS.modal.self.classList.add('hidden');

    // Mark completed
    gameState.data.islands[gameState.data.currentIslandIndex].completed = true;

    // Move next if not last
    if (gameState.data.currentIslandIndex < gameState.data.islands.length - 1) {
        gameState.data.currentIslandIndex++;
        // Create more path if near end? For now just fixed length.
    } else {
        showToast("¡HAS COMPLETADO EL MAPA! Generando nuevas islas...");
        // Extend map
        const newPath = generatePath(5);
        // Adjust ids
        newPath.forEach((n, i) => {
            n.id = gameState.data.islands.length + i;
            n.locked = true;
        });
        gameState.data.islands = [...gameState.data.islands, ...newPath];
        gameState.data.currentIslandIndex++;
    }

    renderIslands();
    handleManualSave(); // Auto save on progress
}

// --- Init ---
ELEMENTS.btn.start.addEventListener('click', handleLogin);
ELEMENTS.btn.save.addEventListener('click', handleManualSave);
