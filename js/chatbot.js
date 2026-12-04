// GymPilot Agentic AI Copilot - Full Gym Owner Operations & WhatsApp Dispatcher
(async function () {
    if (document.getElementById('gpChatbotFab')) return;

    // Only mount PilotAI when the owner is logged in
    if (typeof window.supabaseClient === 'undefined') return;
    const { data: { session } } = await window.supabaseClient.auth.getSession();
    if (!session) return;

    // --- CUSTOMIZED BACK BUTTON (Sub-pages) ---
    const page = window.location.pathname.split('/').pop().toLowerCase();
    if (page && page !== 'dashboard.html' && page !== 'index.html' && !document.querySelector('.gp-back-btn')) {
        const backBtn = document.createElement('button');
        backBtn.className = 'gp-back-btn';
        backBtn.innerHTML = '← Dashboard';
        backBtn.addEventListener('click', () => {
            if (window.history.length > 1) window.history.back();
            else window.location.href = 'dashboard.html';
        });
        document.body.appendChild(backBtn);
    }

    // --- UNIQUE & SIMPLE POPUP LOADER ---
    const loader = document.createElement('div');
    loader.className = 'gp-loader-overlay';
    loader.innerHTML = `<div class="gp-loader-card"><div class="gp-loader-ring"></div><span>LOADING...</span></div>`;
    document.body.appendChild(loader);

    window.showGymLoader = () => loader.classList.add('active');
    window.hideGymLoader = () => loader.classList.remove('active');

    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href]');
        if (!link) return;
        const href = link.getAttribute('href');
        if (href && !href.startsWith('#') && !href.startsWith('http') && link.target !== '_blank') {
            window.showGymLoader();
        }
    });

    const fab = document.createElement('button');
    fab.id = 'gpChatbotFab';
    fab.className = 'gp-chatbot-fab';
    fab.innerHTML = '<span class="gp-pulse-dot"></span><span>PILOT AI</span>';

    const drawer = document.createElement('div');
    drawer.id = 'gpChatbotDrawer';
    drawer.className = 'gp-chatbot-drawer';
    drawer.innerHTML = `
        <div class="gp-chatbot-header">
            <div class="gp-chatbot-title">
                <span class="gp-pulse-dot"></span>
                <div>
                    <h3>PILOT AI</h3>
                    <span>Full Gym Owner Copilot</span>
                </div>
            </div>
            <button class="gp-chatbot-close" id="gpChatClose" aria-label="Close">✕</button>
        </div>
        <div class="gp-chatbot-messages" id="gpChatMessages">
            <div class="gp-msg bot">
                Hey Boss! I'm <strong>PilotAI</strong> 🤖 I can manage renewals, check revenue & pending dues, find members, or dispatch WhatsApp campaigns.<br><br>
                Type <strong>"help"</strong> to see everything I can do!
            </div>
        </div>
        <div class="gp-quick-chips" id="gpQuickChips">
            <button class="gp-chip" data-q="daily briefing">📋 Briefing</button>
            <button class="gp-chip" data-q="send alerts">🚀 Send Alerts</button>
            <button class="gp-chip" data-q="revenue report">💰 Revenue</button>
            <button class="gp-chip" data-q="pending dues">⚠️ Dues</button>
            <button class="gp-chip" data-q="help">❓ Help</button>
        </div>
        <form class="gp-chatbot-input-row" id="gpChatForm">
            <input type="text" id="gpChatInput" placeholder="Ask anything (e.g. find Rahul, revenue, send alerts)..." autocomplete="off" />
            <button type="submit">Run</button>
        </form>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(drawer);

    const messagesEl = document.getElementById('gpChatMessages');
    const inputEl = document.getElementById('gpChatInput');
    const formEl = document.getElementById('gpChatForm');
    const closeBtn = document.getElementById('gpChatClose');

    function toggleDrawer() {
        drawer.classList.toggle('open');
        if (drawer.classList.contains('open')) inputEl.focus();
    }

    fab.addEventListener('click', toggleDrawer);
    closeBtn.addEventListener('click', toggleDrawer);

    function appendMessage(html, sender) {
        const div = document.createElement('div');
        div.className = `gp-msg ${sender}`;
        div.innerHTML = html;
        messagesEl.appendChild(div);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return div;
    }

    // --- UTILITY HELPERS ---
    function formatPhone(phone) {
        if (!phone) return null;
        let clean = String(phone).trim().replace(/\D/g, '');
        if (clean.length === 10) clean = `91${clean}`;
        return clean.length >= 10 ? clean : null;
    }

    function getDaysLeft(doe) {
        if (!doe) return null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const exp = new Date(doe);
        if (isNaN(exp.getTime())) return null;
        exp.setHours(0, 0, 0, 0);
        return Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
    }

    function isBirthdayToday(dob) {
        if (!dob) return false;
        const today = new Date();
        const bday = new Date(dob);
        return !isNaN(bday.getTime()) &&
            today.getDate() === bday.getDate() &&
            today.getMonth() === bday.getMonth();
    }

    async function ensureMembersLoaded() {
        if (Array.isArray(window.members) && window.members.length > 0) {
            return window.members;
        }
        if (typeof window.loadMembers === 'function') {
            await window.loadMembers();
            if (Array.isArray(window.members) && window.members.length > 0) {
                return window.members;
            }
        }
        if (typeof window.supabaseClient !== 'undefined') {
            const { data: { session } } = await window.supabaseClient.auth.getSession();
            if (session) {
                const { data } = await window.supabaseClient
                    .from('members')
                    .select('*')
                    .eq('owner_id', session.user.id)
                    .order('id', { ascending: false });
                if (Array.isArray(data)) {
                    window.members = data;
                    return data;
                }
            }
        }
        return Array.isArray(window.members) ? window.members : [];
    }

    function analyzeGymData(list) {
        const active = [];
        const expired = [];
        const expiringSoon = [];
        const pendingDues = [];
        const birthdays = [];
        let totalCollected = 0;
        let totalPendingAmount = 0;

        list.forEach((m) => {
            const diff = getDaysLeft(m.doe);
            const fee = Number(m.fee || m.amount || m.paid || 0);
            const due = Number(m.due || m.balance || m.pending || 0);

            totalCollected += fee;
            if (due > 0) {
                totalPendingAmount += due;
                pendingDues.push({ ...m, due });
            }

            if (isBirthdayToday(m.dob)) {
                birthdays.push(m);
            }

            if (diff !== null) {
                if (diff < 0) expired.push({ ...m, diff });
                else if (diff <= 3) expiringSoon.push({ ...m, diff });
                else active.push({ ...m, diff });
            }
        });

        return {
            total: list.length,
            active,
            expired,
            expiringSoon,
            pendingDues,
            birthdays,
            totalCollected,
            totalPendingAmount
        };
    }

    // --- WHATSAPP MESSAGE TEMPLATES ---
    function buildMessage(member, type, customText = '') {
        if (type === 'custom') {
            return customText.replace(/\{name\}/gi, member.name || 'Member');
        }
        if (type === 'expired') {
            return `Hey ${member.name}! 💪 Your GymPilot membership expired on ${member.doe}. We miss your energy on the floor—renew today and let's get back to crushing your goals! 🔥`;
        }
        if (type === 'due') {
            const dueAmt = member.due || member.balance || member.pending;
            return `Hi ${member.name}! 👋 Friendly reminder from GymPilot: you have a pending fee balance of ₹${dueAmt}. Please clear it on your next visit. Keep crushing it! 💪`;
        }
        if (type === 'birthday') {
            return `Happy Birthday ${member.name}! 🎉🎂 Wishing you strength, health, and new PRs all year round from the entire GymPilot family! 💪🔥`;
        }
        const dayText = member.diff === 0 ? 'today' : `in ${member.diff} day(s) (${member.doe})`;
        return `Hey ${member.name}! ⚡ Heads up—your GymPilot membership expires ${dayText}. Keep your streak alive and renew now! 🏋️‍♂️`;
    }

    function renderDispatchQueue(targets, type, titleLabel, customText = '') {
        const valid = targets.filter((m) => formatPhone(m.phone));
        if (valid.length === 0) {
            return appendMessage(`No valid phone numbers found for <strong>${titleLabel}</strong>.`, 'bot');
        }

        const queueHtml = valid.map((m, idx) => {
            const phone = formatPhone(m.phone);
            const msgType = m._type || type;
            const text = encodeURIComponent(buildMessage(m, msgType, customText));
            const url = `https://wa.me/${phone}?text=${text}`;
            const badge = msgType === 'due' ? `₹${m.due}` : (m.doe || '');
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.08);">
                <span><strong>${idx + 1}. ${m.name}</strong> <small style="opacity:0.75">${badge}</small></span>
                <a href="${url}" target="_blank" class="gp-chip gp-dispatch-link" style="text-decoration:none;">📲 Send</a>
            </div>`;
        }).join('');

        const msg = appendMessage(
            `🚀 <strong>${titleLabel} (${valid.length} ready):</strong><br>` +
            `<small style="opacity:0.8">Tap <strong>📲 Send</strong> to launch pre-filled WhatsApp chats:</small>` +
            `<div style="margin-top:8px;max-height:220px;overflow-y:auto;">${queueHtml}</div>`,
            'bot'
        );

        msg.querySelectorAll('.gp-dispatch-link').forEach((link) => {
            link.addEventListener('click', () => {
                link.textContent = '✅ Sent';
                link.style.opacity = '0.6';
            });
        });
    }

    // --- CORE AGENT ROUTER ---
    async function runAgent(query) {
        const q = query.trim().toLowerCase();

        // 1. HELP / CAPABILITIES
        if (q === 'help' || q.includes('what can you do') || q.includes('commands')) {
            return appendMessage(
                `🤖 <strong>PilotAI Owner Command Guide:</strong><br><br>` +
                `• <strong>Daily Briefing:</strong> <code>"daily briefing"</code><br>` +
                `• <strong>Member Lookup:</strong> <code>"find Rahul"</code> or <code>"status 9876543210"</code><br>` +
                `• <strong>Renewal Alerts:</strong> <code>"scan"</code> or <code>"send alerts"</code><br>` +
                `• <strong>Revenue & Dues:</strong> <code>"revenue report"</code> or <code>"pending dues"</code><br>` +
                `• <strong>Birthday Wishes:</strong> <code>"birthdays"</code><br>` +
                `• <strong>Custom Broadcast:</strong> <code>"broadcast: Gym closed tomorrow"</code><br>` +
                `• <strong>Navigation:</strong> <code>"add member"</code>, <code>"open charts"</code>`,
                'bot'
            );
        }

        // 2. NAVIGATION INTENTS
        if (q.includes('analytic') || q.includes('chart') || q.includes('graph')) {
            setTimeout(() => { window.location.href = 'charts.html'; }, 700);
            return appendMessage('Opening <strong>Analytics & Reports</strong>... 📊', 'bot');
        }
        if (q.includes('add') && (q.includes('member') || q.includes('new'))) {
            setTimeout(() => { window.location.href = 'addform.html'; }, 700);
            return appendMessage('Opening <strong>Add Member</strong> form... ➕', 'bot');
        }

        // Ensure data is available for all data-driven commands
        const list = await ensureMembersLoaded();
        if (list.length === 0 && typeof window.supabaseClient === 'undefined') {
            return appendMessage('Please open the <strong>Dashboard</strong> or <strong>Members</strong> page while logged in so I can access your live gym database!', 'bot');
        }
        const stats = analyzeGymData(list);

        // 3. DAILY EXECUTIVE BRIEFING
        if (q.includes('briefing') || q.includes('summary') || q.includes('overview') || q.includes('report')) {
            if (!q.includes('revenue')) {
                return appendMessage(
                    `📋 <strong>GymPilot Executive Briefing:</strong><br><br>` +
                    `👥 <strong>Total Members:</strong> ${stats.total} (${stats.active.length} Active)<br>` +
                    `⚡ <strong>Expiring (0–3 days):</strong> ${stats.expiringSoon.length}<br>` +
                    `🔥 <strong>Expired:</strong> ${stats.expired.length}<br>` +
                    `💰 <strong>Collected Revenue:</strong> ₹${stats.totalCollected.toLocaleString('en-IN')}<br>` +
                    `⚠️ <strong>Pending Dues:</strong> ₹${stats.totalPendingAmount.toLocaleString('en-IN')} (${stats.pendingDues.length} members)<br>` +
                    `🎂 <strong>Birthdays Today:</strong> ${stats.birthdays.length}`,
                    'bot'
                );
            }
        }

        // 4. MEMBER LOOKUP
        const searchMatch = q.match(/^(?:find|search|lookup|check|status|who is)\s+(.+)$/i);
        if (searchMatch) {
            const term = searchMatch[1].trim().toLowerCase();
            const matches = list.filter((m) =>
                (m.name && m.name.toLowerCase().includes(term)) ||
                (m.phone && String(m.phone).includes(term)) ||
                (m.id && String(m.id).toLowerCase() === term)
            );

            if (matches.length === 0) {
                return appendMessage(`🔍 No member found matching <strong>"${searchMatch[1]}"</strong>.`, 'bot');
            }

            const cards = matches.slice(0, 5).map((m) => {
                const diff = getDaysLeft(m.doe);
                const status = diff === null ? 'Unknown' : (diff < 0 ? `🔥 Expired (${Math.abs(diff)}d ago)` : `✅ Active (${diff}d left)`);
                const phone = formatPhone(m.phone);
                const waBtn = phone ? `<a href="https://wa.me/${phone}" target="_blank" class="gp-chip" style="text-decoration:none;margin-top:4px;display:inline-block;">💬 WhatsApp</a>` : '';
                return `<div style="padding:8px;margin-top:6px;background:rgba(255,255,255,0.05);border-radius:6px;">
                    <strong>${m.name}</strong> (${m.phone || 'No phone'})<br>
                    <small>Plan: ${m.plan || m.package || 'Standard'} • Expiry: ${m.doe || 'N/A'}</small><br>
                    <small>Status: ${status}</small><br>
                    ${waBtn}
                </div>`;
            }).join('');

            return appendMessage(`👤 <strong>Found ${matches.length} match(es):</strong>${cards}`, 'bot');
        }

        // 5. REVENUE & FINANCIALS
        if (q.includes('revenue') || q.includes('income') || q.includes('collection') || q.includes('earning')) {
            return appendMessage(
                `💰 <strong>Financial Snapshot:</strong><br><br>` +
                `• <strong>Total Recorded Fees:</strong> ₹${stats.totalCollected.toLocaleString('en-IN')}<br>` +
                `• <strong>Pending Balances:</strong> ₹${stats.totalPendingAmount.toLocaleString('en-IN')}<br>` +
                `• <strong>Active Paying Base:</strong> ${stats.active.length} members<br><br>` +
                `<small>Tip: Type <strong>"pending dues"</strong> to send payment reminders.</small>`,
                'bot'
            );
        }

        // 6. PENDING DUES / BALANCE COLLECTION
        if (q.includes('due') || q.includes('pending') || q.includes('balance') || q.includes('unpaid')) {
            if (stats.pendingDues.length === 0) {
                return appendMessage('🎉 Zero pending dues! All member accounts are settled.', 'bot');
            }
            return renderDispatchQueue(stats.pendingDues, 'due', `Pending Fee Reminders (₹${stats.totalPendingAmount.toLocaleString('en-IN')})`);
        }

        // 7. BIRTHDAY WISHES
        if (q.includes('birthday') || q.includes('bday')) {
            if (stats.birthdays.length === 0) {
                return appendMessage('🎂 No member birthdays recorded for today.', 'bot');
            }
            return renderDispatchQueue(stats.birthdays, 'birthday', 'Today\'s Birthday Wishes');
        }

        // 8. CUSTOM BROADCAST
        if (q.startsWith('broadcast:') || q.startsWith('announce:')) {
            const rawMsg = query.split(':').slice(1).join(':').trim();
            if (!rawMsg) {
                return appendMessage('Please provide a message after the colon. Example:<br><code>broadcast: Hey {name}, gym opens at 6 AM tomorrow!</code>', 'bot');
            }
            const activePool = [...stats.active, ...stats.expiringSoon];
            return renderDispatchQueue(activePool, 'custom', 'Active Member Broadcast', rawMsg);
        }

        // 9. EXPIRY SCAN & WHATSAPP ALERTS
        if (q.includes('scan') || q.includes('send') || q.includes('whatsapp') || q.includes('expir') || q.includes('alert')) {
            if (q.includes('send alerts') || q.includes('send all')) {
                const allDue = [
                    ...stats.expiringSoon.map((m) => ({ ...m, _type: 'expiring' })),
                    ...stats.expired.map((m) => ({ ...m, _type: 'expired' }))
                ];
                if (allDue.length === 0) {
                    return appendMessage(`✅ Scanned ${stats.total} members—no expired or expiring-soon members right now.`, 'bot');
                }
                return renderDispatchQueue(allDue, 'expiring', 'Renewal Alerts');
            }

            if (q.includes('expiring')) {
                return renderDispatchQueue(stats.expiringSoon, 'expiring', 'Expiring Soon Alerts');
            }
            if (q.includes('expired')) {
                return renderDispatchQueue(stats.expired, 'expired', 'Expired Win-Back Alerts');
            }

            const msg = appendMessage(
                `🔍 <strong>Scan Complete (${stats.total} members):</strong><br>` +
                `• ⚡ Expiring Soon (0–3 days): <strong>${stats.expiringSoon.length}</strong><br>` +
                `• 🔥 Expired: <strong>${stats.expired.length}</strong><br><br>` +
                `<div style="display:flex;gap:6px;flex-wrap:wrap;">` +
                `<button class="gp-chip" data-action="send-expiring">⚡ Send Expiring (${stats.expiringSoon.length})</button>` +
                `<button class="gp-chip" data-action="send-expired">🔥 Send Expired (${stats.expired.length})</button>` +
                `</div>`,
                'bot'
            );

            msg.querySelectorAll('[data-action]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    if (btn.dataset.action === 'send-expiring') renderDispatchQueue(stats.expiringSoon, 'expiring', 'Expiring Soon Alerts');
                    if (btn.dataset.action === 'send-expired') renderDispatchQueue(stats.expired, 'expired', 'Expired Win-Back Alerts');
                });
            });
            return;
        }

        // 10. SMART FALLBACK: CHECK IF USER TYPED JUST A MEMBER NAME
        const directNameMatch = list.filter((m) => m.name && m.name.toLowerCase().includes(q));
        if (directNameMatch.length > 0 && q.length >= 3) {
            return runAgent(`find ${q}`);
        }

        appendMessage(
            `I didn't catch that command. Try:<br>` +
            `• <strong>"daily briefing"</strong> for full gym stats<br>` +
            `• <strong>"find [name]"</strong> to check a member<br>` +
            `• <strong>"pending dues"</strong> to collect balances<br>` +
            `• <strong>"help"</strong> for all commands`,
            'bot'
        );
    }

    function handleQuery(text) {
        const trimmed = text.trim();
        if (!trimmed) return;
        appendMessage(trimmed, 'user');
        setTimeout(() => runAgent(trimmed), 200);
    }

    formEl.addEventListener('submit', (e) => {
        e.preventDefault();
        handleQuery(inputEl.value);
        inputEl.value = '';
    });

    document.getElementById('gpQuickChips').addEventListener('click', (e) => {
        const chip = e.target.closest('.gp-chip');
        if (chip) handleQuery(chip.dataset.q);
    });
})();
