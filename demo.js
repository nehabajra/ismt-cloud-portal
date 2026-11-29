(function () {
  const KEY = 'ismt_demo_v5';
  const sampleModules = [
    { title: 'Cloud Architecture & Virtual Networks', summary: 'VNet segmentation, subnets, NAT Gateway, and multi-tier Azure design.' },
    { title: 'Perimeter Security & WAF V2', summary: 'Application Gateway WAF V2 policies, NSG least-privilege rules, and threat mitigation.' },
    { title: 'Service Deployment & Monitoring', summary: 'Linux web tier provisioning, health probes, and high-availability verification.' }
  ];
  const sampleResources = [
    { id: 1, title: 'Unit 28: Azure Multi-Tier Architecture Guide', category: 'Lecture Notes', course_code: 'CET235', file_type: 'PDF', updated_at: '2026-11-25' },
    { id: 2, title: 'WAF V2 & NSG Hardening Checklist', category: 'Lab Worksheet', course_code: 'CET241', file_type: 'PDF', updated_at: '2026-11-22' }
  ];
  const defaultData = {
    user: null,
    courses: [
      { id: 1, code: 'CET235', title: 'Cloud Computing & Virtualisation', credits: 20, module_count: 3, level: '5', semester: 'Semester 2', enrolled: true, lecturer: 'Dr. Ramesh Adhikari', schedule: 'Mon & Wed 10:00', room: 'Lab 302', description: 'Design and deployment of multi-tier cloud infrastructures on Microsoft Azure.', modules: sampleModules, resources: sampleResources },
      { id: 2, code: 'CET241', title: 'Network Security & Digital Forensics', credits: 20, module_count: 3, level: '5', semester: 'Semester 2', enrolled: true, lecturer: 'Ms. Anjali Shrestha', schedule: 'Tue & Thu 08:30', room: 'Security Lab B', description: 'WAF V2, NSG segmentation and incident analysis.', modules: sampleModules, resources: sampleResources },
      { id: 3, code: 'CET238', title: 'Enterprise Software Architecture', credits: 20, module_count: 3, level: '5', semester: 'Semester 2', enrolled: true, lecturer: 'Mr. Suman Maharjan', schedule: 'Wed & Fri 13:00', room: 'Room 204', description: 'Distributed systems and high-availability web tiers.', modules: sampleModules, resources: sampleResources }
    ],
    resources: sampleResources,
    announcements: [
      { id: 1, title: 'ISMT Cloud Portal Hosted on Microsoft Azure', body: 'Portal traffic is routed through Azure Application Gateway WAF V2 in India South Central.', category: 'IT Services', priority: 'urgent', published_at: '2026-11-29T09:00:00Z', created_at: '2026-11-29T09:00:00Z', author: 'ISMT Cloud Ops' },
      { id: 2, title: 'Unit 28 Cloud Computing Demonstration Schedule', body: 'Practical infrastructure demonstrations will take place in Computer Lab 302.', category: 'Academic', priority: 'high', published_at: '2026-11-27T11:30:00Z', created_at: '2026-11-27T11:30:00Z', author: 'Faculty of Computing' }
    ],
    tickets: [
      { id: 101, reference: 'TKT-2026-101', ticket_number: 'TKT-2026-101', subject: 'Azure Student Subscription Verification', category: 'Account Access', priority: 'high', status: 'resolved', description: 'Confirmed Azure for Students credit activation.', resolution_notes: 'Verified and activated.', created_at: '2026-11-26T10:15:00Z', updated_at: '2026-11-26T14:00:00Z', requester_name: 'Neha Bajracharya', requester_email: 'neha@ismt.edu.np' },
      { id: 102, reference: 'TKT-2026-102', ticket_number: 'TKT-2026-102', subject: 'Campus Wi-Fi Certificate Renewal', category: 'Network and Wi-Fi', priority: 'normal', status: 'open', description: 'Requesting updated WPA2-Enterprise profile for Block B labs.', resolution_notes: '', created_at: '2026-11-28T09:40:00Z', updated_at: '2026-11-28T11:20:00Z', requester_name: 'Neha Bajracharya', requester_email: 'neha@ismt.edu.np' }
    ],
    users: [
      { id: 1, full_name: 'Neha Bajracharya', email: 'neha@ismt.edu.np', role: 'student', department: 'BSc (Hons) Computing', is_active: true },
      { id: 2, full_name: 'Dr. Ramesh Adhikari', email: 'ramesh@ismt.edu.np', role: 'staff', department: 'Faculty of Computing', is_active: true },
      { id: 3, full_name: 'ISMT Cloud Admin', email: 'admin@ismt.edu.np', role: 'admin', department: 'IT Infrastructure', is_active: true }
    ]
  };
  function getSt() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s ? Object.assign({}, defaultData, s) : JSON.parse(JSON.stringify(defaultData)); } catch (e) { return JSON.parse(JSON.stringify(defaultData)); } }
  function saveSt(s) { localStorage.setItem(KEY, JSON.stringify(s)); }
  function res(data, status = 200) { return Promise.resolve(new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })); }
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!url.includes('/api/')) return origFetch(input, init);
    const u = new URL(url, window.location.origin);
    const p = u.pathname;
    const m = ((init && init.method) || 'GET').toUpperCase();
    let b = {}; if (init && init.body && typeof init.body === 'string') { try { b = JSON.parse(init.body); } catch (e) {} }
    const st = getSt();
    if (p === '/api/auth/login' && m === 'POST') {
      const role = b.role || 'student';
      const email = (b.email || '').trim() || (role + '@ismt.edu.np');
      const displayName = email.indexOf('@') > -1 ? email.slice(0, email.indexOf('@')) : email;
      st.user = { id: role === 'admin' ? 3 : role === 'staff' ? 2 : 1, full_name: displayName, email, role, department: 'BSc (Hons) Computer Systems Engineering' };
      saveSt(st); return res({ user: st.user, token: 'demo-token' });
    }
    if (p === '/api/auth/me') return st.user ? res({ user: st.user }) : res({ error: 'Not logged in' }, 401);
    if (p === '/api/auth/logout') { st.user = null; saveSt(st); return res({ ok: true }); }
    if (p === '/api/dashboard') {
      const openCount = st.tickets.filter(x => x.status !== 'resolved' && x.status !== 'closed').length;
      const resolvedCount = st.tickets.filter(x => x.status === 'resolved').length;
      return res({
        user: st.user,
        profile: { student_number: 'ISMT-2024-089', programme: 'BSc (Hons) Computer Systems Engineering', year_of_study: 'Level 5 (Year 2)', department: 'Faculty of Computing' },
        ticket_counts: { open: openCount, in_progress: 0, resolved: resolvedCount, total: st.tickets.length },
        stats: { enrolled_courses: st.courses.length, active_tickets: openCount, open_tickets: openCount, resolved_tickets: resolvedCount, announcements_count: st.announcements.length, resources_count: st.resources.length, total_users: st.users.length },
        courses: st.courses,
        resources: st.resources,
        announcements: st.announcements,
        tickets: st.tickets
      });
    }
    if (p === '/api/courses') {
      const q = (u.searchParams.get('q') || '').toLowerCase();
      const lvl = u.searchParams.get('level') || '';
      const items = st.courses.filter(c => (!q || (c.title + c.code + c.lecturer).toLowerCase().includes(q)) && (!lvl || String(c.level) === String(lvl)));
      return res({ items });
    }
    if (p.startsWith('/api/courses/')) {
      const id = Number(p.split('/').pop());
      return res(st.courses.find(x => x.id === id) || st.courses);
    }
    if (p === '/api/resources') return res({ items: st.resources });
    if (p === '/api/announcements') { if (m === 'POST') { const now = new Date().toISOString(); const it = Object.assign({ id: Date.now(), published_at: now, created_at: now, author: 'Admin' }, b); st.announcements.unshift(it); saveSt(st); return res(it, 201); } return res({ items: st.announcements }); }
    if (p === '/api/tickets') { if (m === 'POST') { const now = new Date().toISOString(); const ref = 'TKT-2026-' + (101 + st.tickets.length); const tk = { id: Date.now(), reference: ref, ticket_number: ref, subject: b.subject || 'Support Request', category: b.category || 'Other', priority: b.priority || 'normal', status: 'open', description: b.description || '', resolution_notes: '', created_at: now, updated_at: now, requester_name: (st.user && st.user.full_name) || 'Student', requester_email: (st.user && st.user.email) || 'student@ismt.edu.np' }; st.tickets.unshift(tk); saveSt(st); return res(tk, 201); } return res({ items: st.tickets }); }
    if (p.startsWith('/api/tickets/')) { const tk = st.tickets.find(x => x.id === Number(p.split('/').pop())) || st.tickets; if (m === 'PUT' || m === 'PATCH') { Object.assign(tk, b, { updated_at: new Date().toISOString() }); saveSt(st); } return res(tk); }
    if (p === '/api/admin/users') return res({ items: st.users });
    if (p.startsWith('/api/admin/users/')) { const usr = st.users.find(x => x.id === Number(p.split('/').pop())); if (usr && (m === 'PATCH' || m === 'PUT')) { Object.assign(usr, b); saveSt(st); } return res(usr || {}); }
    return res({ items: [], ok: true });
  };
})();
