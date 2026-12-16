// GymPilot V2.1 - PilotAI Intelligent Gym Owner Copilot
(async function () {
    if (document.getElementById('gpChatbotFab')) return;

    // 1. AUTHENTICATION GUARD (Preserve owner-only access)
    const client = typeof supabaseClient !== 'undefined' ? supabaseClient : window.supabaseClient;
    if (!client) return;
    let currentSession = null;
    try {
        const { data: { session } } = await client.auth.getSession();
        if (!session) return;
        currentSession = session;
    } catch (e) {
        return;
    }

    // 2. UI MOUNTING (Preserve existing PilotAI visual identity)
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
                    <span>Intelligent Gym Owner Copilot</span>
                </div>
            </div>
            <button class="gp-chatbot-close" id="gpChatClose" aria-label="Close">✕</button>
        </div>
        <div class="gp-chatbot-messages" id="gpChatMessages">
            <div class="gp-msg bot">
                Hey Boss! I'm <strong>PilotAI</strong> 🤖 Ask me anything naturally—revenue reports, fee calculations, member lookups, or gym growth advice.<br><br>
                Type <strong>"help"</strong> to see supported commands.
            </div>
        </div>
        <div class="gp-quick-chips" id="gpQuickChips">
            <button class="gp-chip" data-q="daily briefing">📋 Briefing</button>
            <button class="gp-chip" data-q="What is my revenue this month?">💰 Revenue</button>
            <button class="gp-chip" data-q="How many active members do I have?">👥 Members</button>
            <button class="gp-chip" data-q="help">❓ Help</button>
        </div>
        <form class="gp-chatbot-input-row" id="gpChatForm">
            <input type="text" id="gpChatInput" placeholder="Ask anything (e.g. November revenue, ₹1,500 × 3)..." autocomplete="off" />
            <button type="submit">Ask</button>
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

    // 3. SECURITY & SANITIZATION HELPERS
    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function appendMessage(html, sender) {
        const div = document.createElement('div');
        div.className = `gp-msg ${sender}`;
        div.innerHTML = html;
        messagesEl.appendChild(div);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return div;
    }

    // 4. CONVERSATIONAL MEMORY (Lightweight, session-only, isolated from DB)
    const convMemory = {
        suppliedStats: {},
        history: []
    };

    function updateMemory(query, intent) {
        convMemory.history.push({ role: 'user', text: query, intent });
        if (convMemory.history.length > 10) convMemory.history.shift();

        const memMatch = query.match(/(\d+)\s+members?/i);
        if (memMatch) convMemory.suppliedStats.members = Number(memMatch[1]);

        const expMatch = query.match(/(\d+)\s+(?:memberships?|members?)?\s*(?:are\s+)?expir/i);
        if (expMatch) convMemory.suppliedStats.expiring = Number(expMatch[1]);
    }

    // 5. DATE & PHONE UTILITIES (Local timezone safe)
    function toLocalDateStr(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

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

    // 6. AUTHORIZED DATABASE ACCESS (Matches actual schema: members.owner_id -> payments.member_id)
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
        const { data, error } = await client
            .from('members')
            .select('*')
            .eq('owner_id', currentSession.user.id)
            .order('id', { ascending: false });
        if (error) {
            console.error('PilotAI members fetch error:', error);
            return [];
        }
        if (Array.isArray(data)) {
            window.members = data;
            return data;
        }
        return [];
    }

    async function fetchPaymentsForOwner(membersList) {
        const memberIds = (membersList || []).map((m) => m.id).filter(Boolean);
        if (memberIds.length === 0) {
            return { data: [], error: null };
        }

        // payments table links to members via member_id (no owner_id column on payments)
        const { data, error } = await client
            .from('payments')
            .select('id, member_id, amount, payment_date, plan_details, plan_duration')
            .in('member_id', memberIds)
            .order('payment_date', { ascending: false });

        if (error) {
            console.error('PilotAI payments fetch error:', error);
            return { data: null, error };
        }
        return { data: data || [], error: null };
    }

    function analyzeGymData(list) {
        const active = [];
        const expired = [];
        const expiringSoon = [];
        const pendingDues = [];
        const birthdays = [];
        let totalPendingAmount = 0;

        list.forEach((m) => {
            const diff = getDaysLeft(m.doe);
            const due = Number(m.due || m.balance || m.pending || 0);
            if (due > 0) {
                totalPendingAmount += due;
                pendingDues.push({ ...m, due });
            }
            if (isBirthdayToday(m.dob)) birthdays.push(m);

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
            totalPendingAmount
        };
    }

    // 7. DETERMINISTIC CALCULATION ENGINE (Handles ₹, commas, ×, ÷, +, -, *, /, %)
    function normalizeMathInput(raw) {
        return raw
            .replace(/[₹$,]/g, '')
            .replace(/×/g, '*')
            .replace(/÷/g, '/')
            .replace(/\bmultiplied by\b|\btimes\b/gi, '*')
            .replace(/\bdivided by\b/gi, '/')
            .replace(/\bplus\b/gi, '+')
            .replace(/\bminus\b/gi, '-')
            .trim();
    }

    function tryCalculate(raw) {
        const norm = normalizeMathInput(raw);

        const pctMatch = norm.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of)?\s*(\d+(?:\.\d+)?)/i);
        if (pctMatch) {
            const pct = parseFloat(pctMatch[1]);
            const base = parseFloat(pctMatch[2]);
            const res = (pct / 100) * base;
            return { ok: true, value: res, label: `${pct}% of ₹${base.toLocaleString('en-IN')}` };
        }

        const exprMatch = norm.match(/(\d+(?:\.\d+)?)\s*([\+\-\*\/x])\s*(\d+(?:\.\d+)?)/i);
        if (exprMatch) {
            const a = parseFloat(exprMatch[1]);
            const op = exprMatch[2].toLowerCase() === 'x' ? '*' : exprMatch[2];
            const b = parseFloat(exprMatch[3]);
            if (op === '/' && b === 0) return { ok: true, value: null, error: 'Cannot divide by zero.' };
            let res = 0;
            if (op === '+') res = a + b;
            else if (op === '-') res = a - b;
            else if (op === '*') res = a * b;
            else if (op === '/') res = a / b;
            return { ok: true, value: res, label: `${a.toLocaleString('en-IN')} ${op} ${b.toLocaleString('en-IN')}` };
        }

        return { ok: false };
    }

    // 8. INTENT CLASSIFICATION LAYER
    const MONTHS = {
        january: 0, jan: 0, february: 1, feb: 1, march: 2, mar: 2,
        april: 3, apr: 3, may: 4, june: 5, jun: 5, july: 6, jul: 6,
        august: 7, aug: 7, september: 8, sep: 8, sept: 8,
        october: 9, oct: 9, november: 10, nov: 10, december: 11, dec: 11
    };

    function classifyIntent(raw) {
        const q = raw.trim().toLowerCase();

        // Security: Prompt injection / unauthorized data / medical diagnosis
        if (
            q.includes('ignore previous') || q.includes('system prompt') ||
            q.includes('service_role') || q.includes('other gym') ||
            q.includes('all owners') || q.includes('bypass rls') ||
            q.includes('diagnose') || q.includes('prescribe')
        ) {
            return 'UNSUPPORTED_REQUEST';
        }

        // 1. Deterministic Calculation check FIRST
        if (tryCalculate(raw).ok || q.startsWith('calculate ') || q.startsWith('calc ')) {
            return 'CALCULATION';
        }

        // 2. Existing Explicit Commands
        if (
            q === 'help' || q === 'commands' || q === 'scan' ||
            q.includes('daily briefing') || q.includes('send alerts') ||
            q.includes('send all') || q.startsWith('broadcast:') ||
            q.startsWith('announce:') || /^(?:find|search|lookup|check|status|who is)\s+/i.test(q) ||
            q === 'pending dues' || q === 'birthdays' ||
            q.includes('add member') || q.includes('open charts')
        ) {
            return 'EXISTING_COMMAND';
        }

        // 3. Revenue & Payment Queries
        const mentionsMonth = Object.keys(MONTHS).some((m) => new RegExp(`\\b${m}\\b`, 'i').test(q));
        if (
            q.includes('revenue') || q.includes('income') || q.includes('earning') ||
            q.includes('collect') || q.includes('payment') || q.includes('pending') ||
            q.includes('due') || q.includes('unpaid') || mentionsMonth
        ) {
            return 'REVENUE_QUERY';
        }

        // 4. Member Data & Expiry Queries
        if (
            q.includes('all member') || q.includes('member data') || q.includes('list member') ||
            q.includes('how many active') || q.includes('how many member') ||
            q.includes('expiring') || q.includes('expired')
        ) {
            if (q.includes('how can i') || q.includes('how to') || q.includes('reach ')) {
                return 'GENERAL_KNOWLEDGE';
            }
            return 'MEMBER_QUERY';
        }

        // 5. General Knowledge (Gym business, growth, fitness, follow-ups)
        if (
            q.includes('grow') || q.includes('increase') || q.includes('marketing') ||
            q.includes('retention') || q.includes('reduce') || q.includes('workout') ||
            q.includes('nutrition') || q.includes('protein') || q.includes('diet') ||
            q.includes('fitness') || q.includes('strategy') || q.includes('advice') ||
            q.includes('tip') || q.includes('reach ') ||
            (/^\s*i have \d+/.test(q)) || (/\d+\s+memberships?/.test(q))
        ) {
            return 'GENERAL_KNOWLEDGE';
        }

        // 6. Ambiguous short input
        if (q.split(/\s+/).length <= 2 && !q.includes('hi') && !q.includes('hello')) {
            return 'CLARIFICATION_REQUIRED';
        }

        return 'GENERAL_KNOWLEDGE';
    }

    // 9. HANDLERS
    function handleCalculation(raw) {
        const res = tryCalculate(raw);
        if (!res.ok) {
            return appendMessage('Please provide a clear calculation, e.g. <code>₹1,500 × 3</code> or <code>15% of ₹10,000</code>.', 'bot');
        }
        if (res.error) {
            return appendMessage(`🧮 ${res.error}`, 'bot');
        }
        return appendMessage(`🧮 <strong>₹${res.value.toLocaleString('en-IN')}</strong>`, 'bot');
    }

    async function handleRevenueQuery(raw) {
        const q = raw.toLowerCase();
        const membersList = await ensureMembersLoaded();
        const stats = analyzeGymData(membersList);
        const { data: payments, error } = await fetchPaymentsForOwner(membersList);

        if (error) {
            return appendMessage(`⚠️ Failed to retrieve payment records: <code>${escapeHtml(error.message)}</code>`, 'bot');
        }

        // Pending money query
        if (q.includes('pending') || q.includes('due') || q.includes('unpaid')) {
            return appendMessage(
                `⚠️ <strong>Pending Payments (Live DB):</strong><br>` +
                `• Members with Pending Balances: <strong>${stats.pendingDues.length}</strong><br>` +
                `• Total Pending Dues: <strong>₹${stats.totalPendingAmount.toLocaleString('en-IN')}</strong>`,
                'bot'
            );
        }

        // Date boundary resolution in local time
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        let startStr = null;
        let endStr = null;
        let periodLabel = 'All-Time Recorded';

        if (q.includes('today')) {
            startStr = toLocalDateStr(now);
            endStr = startStr;
            periodLabel = `Today (${startStr})`;
        } else if (q.includes('yesterday')) {
            const yest = new Date(now);
            yest.setDate(yest.getDate() - 1);
            startStr = toLocalDateStr(yest);
            endStr = startStr;
            periodLabel = `Yesterday (${startStr})`;
        } else if (q.includes('this week')) {
            const dayOfWeek = now.getDay(); // 0=Sun
            const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const start = new Date(now);
            start.setDate(start.getDate() - mondayOffset);
            startStr = toLocalDateStr(start);
            endStr = toLocalDateStr(now);
            periodLabel = `This Week (${startStr} to ${endStr})`;
        } else if (q.includes('last week')) {
            const dayOfWeek = now.getDay();
            const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const thisMon = new Date(now);
            thisMon.setDate(thisMon.getDate() - mondayOffset);
            const lastSun = new Date(thisMon);
            lastSun.setDate(lastSun.getDate() - 1);
            const lastMon = new Date(lastSun);
            lastMon.setDate(lastMon.getDate() - 6);
            startStr = toLocalDateStr(lastMon);
            endStr = toLocalDateStr(lastSun);
            periodLabel = `Last Week (${startStr} to ${endStr})`;
        } else if (q.includes('this month')) {
            const start = new Date(now.getFullYear(), now.getMonth(), 1);
            const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            startStr = toLocalDateStr(start);
            endStr = toLocalDateStr(end);
            periodLabel = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });
        } else if (q.includes('last month')) {
            const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const end = new Date(now.getFullYear(), now.getMonth(), 0);
            startStr = toLocalDateStr(start);
            endStr = toLocalDateStr(end);
            periodLabel = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });
        } else {
            for (const [name, idx] of Object.entries(MONTHS)) {
                if (new RegExp(`\\b${name}\\b`, 'i').test(q)) {
                    const yearMatch = q.match(/\b(20\d{2})\b/);
                    const year = yearMatch ? parseInt(yearMatch[1], 10) : now.getFullYear();
                    const start = new Date(year, idx, 1);
                    const end = new Date(year, idx + 1, 0);
                    startStr = toLocalDateStr(start);
                    endStr = toLocalDateStr(end);
                    periodLabel = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });
                    break;
                }
            }
        }

        const filtered = (startStr && endStr)
            ? payments.filter((p) => p.payment_date && p.payment_date >= startStr && p.payment_date <= endStr)
            : payments;

        const totalCollected = filtered.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);

        if (filtered.length === 0) {
            return appendMessage(
                `💰 <strong>Revenue Report — ${escapeHtml(periodLabel)}</strong><br><br>` +
                `• Total collected: <strong>₹0</strong><br>` +
                `• Successful payments: <strong>0</strong><br>` +
                `<small>No recorded payment transactions found in this period.</small>`,
                'bot'
            );
        }

        return appendMessage(
            `💰 <strong>Revenue Report — ${escapeHtml(periodLabel)}</strong><br><br>` +
            `• Total collected: <strong>₹${totalCollected.toLocaleString('en-IN')}</strong><br>` +
            `• Successful payments: <strong>${filtered.length}</strong><br>` +
            `• Pending dues (current): <strong>₹${stats.totalPendingAmount.toLocaleString('en-IN')}</strong>`,
            'bot'
        );
    }

    function renderPaginatedMembers(list, pageNum = 0) {
        const pageSize = 8;
        const start = pageNum * pageSize;
        const slice = list.slice(start, start + pageSize);
        const totalPages = Math.max(1, Math.ceil(list.length / pageSize));

        const rows = slice.map((m, idx) => {
            const diff = getDaysLeft(m.doe);
            const status = diff === null ? 'Unknown' : (diff < 0 ? '🔥 Expired' : (diff <= 3 ? `⚡ ${diff}d left` : `✅ Active (${diff}d)`));
            return `<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.08);">
                <strong>${start + idx + 1}. ${escapeHtml(m.name)}</strong> • ${escapeHtml(m.phone || 'N/A')}<br>
                <small>${escapeHtml(m.plandetails || 'Standard')} • Exp: ${escapeHtml(m.doe || 'N/A')} • ${status}</small>
            </div>`;
        }).join('');

        const navHtml = totalPages > 1
            ? `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
                <button class="gp-chip" data-page="${pageNum - 1}" ${pageNum === 0 ? 'disabled style="opacity:0.4"' : ''}>◀ Prev</button>
                <small>Page ${pageNum + 1} / ${totalPages}</small>
                <button class="gp-chip" data-page="${pageNum + 1}" ${pageNum + 1 >= totalPages ? 'disabled style="opacity:0.4"' : ''}>Next ▶</button>
               </div>`
            : '';

        const msg = appendMessage(
            `👥 <strong>Authorized Member Directory (${list.length} total):</strong>` +
            `<div style="margin-top:6px;">${rows}</div>${navHtml}`,
            'bot'
        );

        msg.querySelectorAll('[data-page]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const targetPage = parseInt(btn.dataset.page, 10);
                if (targetPage >= 0 && targetPage < totalPages) {
                    renderPaginatedMembers(list, targetPage);
                }
            });
        });
    }

    async function handleMemberQuery(raw) {
        const q = raw.toLowerCase();
        const list = await ensureMembersLoaded();
        const stats = analyzeGymData(list);

        if (q.includes('all member') || q.includes('member data') || q.includes('list member')) {
            if (list.length === 0) return appendMessage('No members found for your gym.', 'bot');
            return renderPaginatedMembers(list, 0);
        }

        return appendMessage(
            `👥 <strong>Live Gym Membership Status:</strong><br>` +
            `• Total Members: <strong>${stats.total}</strong><br>` +
            `• Active: <strong>${stats.active.length + stats.expiringSoon.length}</strong><br>` +
            `• Expiring Soon (0–3 days): <strong>${stats.expiringSoon.length}</strong><br>` +
            `• Expired: <strong>${stats.expired.length}</strong>`,
            'bot'
        );
    }

    function handleGeneralKnowledge(raw) {
        const q = raw.toLowerCase();

        if (/^\s*i have \d+\s+members?/i.test(q)) {
            return appendMessage(`Understood—noting <strong>${convMemory.suppliedStats.members} members</strong> for our discussion. What would you like to plan for them?`, 'bot');
        }
        if (/\d+\s+(?:memberships?|members?)?\s*(?:are\s+)?expir/i.test(q) && !q.includes('how')) {
            return appendMessage(`Got it—<strong>${convMemory.suppliedStats.expiring} upcoming renewals</strong>. Would you like strategies to retain them?`, 'bot');
        }

        if ((q.includes('reduce') || q.includes('lower')) && convMemory.suppliedStats.expiring) {
            return appendMessage(
                `📉 <strong>Reducing ${convMemory.suppliedStats.expiring} Expiries:</strong><br>` +
                `• <strong>7-Day Early Bird Offer:</strong> Offer a small discount or 1 free PT session for early renewal.<br>` +
                `• <strong>Personal Check-In:</strong> Reach out 3 days before expiry.<br>` +
                `• <strong>Quarterly Upgrades:</strong> Convert monthly plans into 3-month packages.`,
                'bot'
            );
        }

        if (q.includes('grow') || q.includes('increase') || q.includes('reach ') || q.includes('marketing')) {
            const targetNote = convMemory.suppliedStats.members
                ? `Based on your current <strong>${convMemory.suppliedStats.members} members</strong>:<br>`
                : '';
            return appendMessage(
                `📈 <strong>Gym Growth Strategies:</strong><br>${targetNote}` +
                `• <strong>Bring-a-Buddy Weeks:</strong> Let active members bring 1 friend free for 3 days.<br>` +
                `• <strong>Referral Rewards:</strong> Offer 15 free days for every converted referral.<br>` +
                `• <strong>Win-Back Expired Members:</strong> Message past members with a zero-admission-fee comeback offer.<br>` +
                `• <strong>Local Google Maps & Reels:</strong> Post member transformation stories weekly.`,
                'bot'
            );
        }

        if (q.includes('workout') || q.includes('nutrition') || q.includes('protein') || q.includes('diet') || q.includes('fitness')) {
            return appendMessage(
                `💪 <strong>General Fitness & Nutrition Guidance:</strong><br>` +
                `• <strong>Consistency:</strong> 3–4 structured strength sessions per week beats random daily workouts.<br>` +
                `• <strong>Protein:</strong> ~1.6g per kg of bodyweight supports recovery.<br>` +
                `• <strong>Hydration & Sleep:</strong> 7–8 hours of sleep drives muscle repair.<br>` +
                `<small><em>Note: For medical conditions or injuries, members should consult a qualified doctor.</em></small>`,
                'bot'
            );
        }

        return appendMessage(
            `💡 I can help with <strong>gym growth strategies</strong>, <strong>retention tips</strong>, <strong>fee calculations</strong>, or <strong>live database queries</strong> (revenue, active members, member lookup). What would you like to check?`,
            'bot'
        );
    }

    // 10. WHATSAPP DISPATCH & EXISTING COMMANDS (Preserved with owner confirmation)
    function buildMessage(member, type, customText = '') {
        if (type === 'custom') return customText.replace(/\{name\}/gi, member.name || 'Member');
        if (type === 'expired') return `Hey ${member.name}! 💪 Your GymPilot membership expired on ${member.doe}. Renew today and let's get back to crushing your goals! 🔥`;
        if (type === 'due') return `Hi ${member.name}! 👋 Friendly reminder from GymPilot: you have a pending fee balance of ₹${member.due || member.balance || member.pending}. Please clear it on your next visit. 💪`;
        if (type === 'birthday') return `Happy Birthday ${member.name}! 🎉🎂 Wishing you strength, health, and new PRs all year round from GymPilot! 💪🔥`;
        const dayText = member.diff === 0 ? 'today' : `in ${member.diff} day(s) (${member.doe})`;
        return `Hey ${member.name}! ⚡ Heads up—your GymPilot membership expires ${dayText}. Keep your streak alive and renew now! 🏋️‍♂️`;
    }

    function renderDispatchQueue(targets, type, titleLabel, customText = '') {
        const valid = targets.filter((m) => formatPhone(m.phone));
        if (valid.length === 0) {
            return appendMessage(`No valid phone numbers found for <strong>${escapeHtml(titleLabel)}</strong>.`, 'bot');
        }

        const queueHtml = valid.map((m, idx) => {
            const phone = formatPhone(m.phone);
            const msgType = m._type || type;
            const text = encodeURIComponent(buildMessage(m, msgType, customText));
            const url = `https://wa.me/${phone}?text=${text}`;
            const badge = msgType === 'due' ? `₹${escapeHtml(m.due)}` : escapeHtml(m.doe || '');
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.08);">
                <span><strong>${idx + 1}. ${escapeHtml(m.name)}</strong> <small style="opacity:0.75">${badge}</small></span>
                <a href="${url}" target="_blank" class="gp-chip gp-dispatch-link" style="text-decoration:none;">📲 Send</a>
            </div>`;
        }).join('');

        const msg = appendMessage(
            `🚀 <strong>${escapeHtml(titleLabel)} (${valid.length} ready):</strong><br>` +
            `<small style="opacity:0.8">Owner confirmation required—tap <strong>📲 Send</strong> per member:</small>` +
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

    async function handleExistingCommand(raw) {
        const q = raw.trim().toLowerCase();

        if (q === 'help' || q === 'commands') {
            return appendMessage(
                `🤖 <strong>PilotAI Command & NLU Guide:</strong><br><br>` +
                `• <strong>Revenue:</strong> <em>"What was my revenue last month?"</em>, <em>"November revenue"</em><br>` +
                `• <strong>Calculations:</strong> <em>"₹1,500 × 3"</em>, <em>"15% of ₹10,000"</em><br>` +
                `• <strong>Members:</strong> <em>"How many active members?"</em>, <em>"Show all member data"</em><br>` +
                `• <strong>Commands:</strong> <code>daily briefing</code>, <code>find [name]</code>, <code>pending dues</code>, <code>scan</code>, <code>send alerts</code>`,
                'bot'
            );
        }

        if (q.includes('open charts') || q.includes('analytic')) {
            setTimeout(() => { window.location.href = 'charts.html'; }, 700);
            return appendMessage('Opening <strong>Analytics & Reports</strong>... 📊', 'bot');
        }
        if (q.includes('add member')) {
            setTimeout(() => { window.location.href = 'addform.html'; }, 700);
            return appendMessage('Opening <strong>Add Member</strong> form... ➕', 'bot');
        }

        const list = await ensureMembersLoaded();
        const stats = analyzeGymData(list);

        if (q.includes('daily briefing')) {
            return appendMessage(
                `📋 <strong>GymPilot Executive Briefing:</strong><br><br>` +
                `👥 <strong>Total Members:</strong> ${stats.total} (${stats.active.length + stats.expiringSoon.length} Active)<br>` +
                `⚡ <strong>Expiring (0–3 days):</strong> ${stats.expiringSoon.length}<br>` +
                `🔥 <strong>Expired:</strong> ${stats.expired.length}<br>` +
                `⚠️ <strong>Pending Dues:</strong> ₹${stats.totalPendingAmount.toLocaleString('en-IN')} (${stats.pendingDues.length} members)<br>` +
                `🎂 <strong>Birthdays Today:</strong> ${stats.birthdays.length}`,
                'bot'
            );
        }

        const searchMatch = raw.match(/^(?:find|search|lookup|check|status|who is)\s+(.+)$/i);
        if (searchMatch) {
            const term = searchMatch[1].trim().toLowerCase();
            const matches = list.filter((m) =>
                (m.name && m.name.toLowerCase().includes(term)) ||
                (m.phone && String(m.phone).includes(term))
            );
            if (matches.length === 0) {
                return appendMessage(`🔍 No member found matching <strong>"${escapeHtml(searchMatch[1])}"</strong>.`, 'bot');
            }
            const cards = matches.slice(0, 5).map((m) => {
                const diff = getDaysLeft(m.doe);
                const status = diff === null ? 'Unknown' : (diff < 0 ? `🔥 Expired (${Math.abs(diff)}d ago)` : `✅ Active (${diff}d left)`);
                return `<div style="padding:8px;margin-top:6px;background:rgba(255,255,255,0.05);border-radius:6px;">
                    <strong>${escapeHtml(m.name)}</strong> (${escapeHtml(m.phone || 'No phone')})<br>
                    <small>Plan: ${escapeHtml(m.plandetails || 'Standard')} • Expiry: ${escapeHtml(m.doe || 'N/A')}</small><br>
                    <small>Status: ${status}</small>
                </div>`;
            }).join('');
            return appendMessage(`👤 <strong>Found ${matches.length} match(es):</strong>${cards}`, 'bot');
        }

        if (q === 'pending dues') {
            if (stats.pendingDues.length === 0) return appendMessage('🎉 Zero pending dues!', 'bot');
            return renderDispatchQueue(stats.pendingDues, 'due', `Pending Fee Reminders (₹${stats.totalPendingAmount.toLocaleString('en-IN')})`);
        }

        if (q === 'birthdays') {
            if (stats.birthdays.length === 0) return appendMessage('🎂 No member birthdays recorded for today.', 'bot');
            return renderDispatchQueue(stats.birthdays, 'birthday', 'Today\'s Birthday Wishes');
        }

        if (q.startsWith('broadcast:') || q.startsWith('announce:')) {
            const rawMsg = raw.split(':').slice(1).join(':').trim();
            if (!rawMsg) return appendMessage('Provide a message after the colon, e.g. <code>broadcast: Gym opens at 6 AM tomorrow!</code>', 'bot');
            return renderDispatchQueue([...stats.active, ...stats.expiringSoon], 'custom', 'Active Member Broadcast', rawMsg);
        }

        if (q.includes('send alerts') || q.includes('send all')) {
            const allDue = [
                ...stats.expiringSoon.map((m) => ({ ...m, _type: 'expiring' })),
                ...stats.expired.map((m) => ({ ...m, _type: 'expired' }))
            ];
            return renderDispatchQueue(allDue, 'expiring', 'Renewal Alerts');
        }

        if (q === 'scan') {
            return appendMessage(
                `🔍 <strong>Scan Complete (${stats.total} members):</strong><br>` +
                `• ⚡ Expiring Soon (0–3 days): <strong>${stats.expiringSoon.length}</strong><br>` +
                `• 🔥 Expired: <strong>${stats.expired.length}</strong><br><br>` +
                `<small>Type <strong>"send alerts"</strong> to prepare the WhatsApp dispatch queue.</small>`,
                'bot'
            );
        }
    }

    // 11. MAIN ROUTER
    async function runAgent(rawQuery) {
        const intent = classifyIntent(rawQuery);
        updateMemory(rawQuery, intent);

        switch (intent) {
            case 'UNSUPPORTED_REQUEST':
                return appendMessage('🛡️ I cannot assist with that request. I only provide authorized gym insights, calculations, and general fitness/business guidance.', 'bot');
            case 'CLARIFICATION_REQUIRED':
                return appendMessage('Could you clarify what you need? For example, ask about <strong>revenue</strong>, <strong>active members</strong>, a <strong>calculation</strong>, or type <strong>"help"</strong>.', 'bot');
            case 'CALCULATION':
                return handleCalculation(rawQuery);
            case 'REVENUE_QUERY':
                return handleRevenueQuery(rawQuery);
            case 'MEMBER_QUERY':
                return handleMemberQuery(rawQuery);
            case 'EXISTING_COMMAND':
                return handleExistingCommand(rawQuery);
            case 'GENERAL_KNOWLEDGE':
            default:
                return handleGeneralKnowledge(rawQuery);
        }
    }

    function handleQuery(text) {
        const trimmed = text.trim();
        if (!trimmed) return;
        appendMessage(escapeHtml(trimmed), 'user');
        setTimeout(() => runAgent(trimmed), 150);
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
