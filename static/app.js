function app() {
    return {
        dark: localStorage.getItem('theme') === 'dark',
        activeTab: 'overview',
        tabs: [
            { id: 'overview', label: 'Обзор', mobileLabel: 'Обзор', icon: 'ri-dashboard-line' },
            { id: 'accounts', label: 'Счета', mobileLabel: 'Счета', icon: 'ri-bank-line' },
            { id: 'analytics', label: 'Аналитика', mobileLabel: 'Аналитика', icon: 'ri-bar-chart-line' },
        ],
        period: '1m',
        periods: [
            { value: '1m', label: '1М' },
            { value: '3m', label: '3М' },
            { value: '6m', label: '6М' },
            { value: '1y', label: '1Г' },
            { value: 'all', label: 'ВСЁ' },
        ],

        summary: { total: 0, change_absolute: 0, change_percent: 0, period: '1m' },
        accounts: [],
        filteredAccounts: [],
        allCategories: [],
        historyStacked: false,
        searchQuery: '',
        categoryFilter: '',
        expandedAccount: null,
        balanceHistories: {},

        accountModal: false,
        editingAccount: null,
        accountForm: { name: '', category: '', currency: 'RUB', note: '' },

        balanceModal: false,
        balanceFormMode: 'new',
        selectedAccount: null,
        editingBalanceId: null,
        balanceForm: { date: '', amount: '' },

        charts: {},
        chartLock: {},

        async init() {
            if (this.dark) document.documentElement.classList.add('dark');
            this.$watch('dark', val => {
                localStorage.setItem('theme', val ? 'dark' : 'light');
                document.documentElement.classList.toggle('dark', val);
                this.reloadAllCharts();
            });
            await this.loadAccounts();
            this.filterAccounts();
            await this.loadSummary();
            await this.$nextTick();
            requestAnimationFrame(() => {
                this.loadAllOverviewCharts();
            });
        },

        switchTab(tabId) {
            if (this.activeTab === tabId) return;
            this.activeTab = tabId;
            this.$nextTick(() => {
                requestAnimationFrame(() => {
                    if (tabId === 'overview') this.loadAllOverviewCharts();
                    if (tabId === 'analytics') { this.loadMonthlyChart(); this.loadCurrencyChart(); this.loadCategoryBarChart(); }
                });
            });
        },

        async refreshOverview() {
            await this.loadSummary();
            this.$nextTick(() => {
                requestAnimationFrame(() => {
                    this.loadHistoryChart();
                    this.loadWaterfallChart();
                    this.loadMonthlyMiniChart();
                });
            });
        },

        loadAllOverviewCharts() {
            this.loadHistoryChart();
            this.loadWaterfallChart();
            this.loadBreakdownChart();
            this.loadMonthlyMiniChart();
        },

        reloadAllCharts() {
            Object.keys(this.charts).forEach(key => {
                if (this.charts[key]) {
                    this.charts[key].destroy();
                    delete this.charts[key];
                }
            });
            this.chartLock = {};
            this.$nextTick(() => {
                requestAnimationFrame(() => {
                    if (this.activeTab === 'overview') this.loadAllOverviewCharts();
                    if (this.activeTab === 'analytics') { this.loadMonthlyChart(); this.loadCurrencyChart(); this.loadCategoryBarChart(); }
                });
            });
        },

        filterAccounts() {
            let result = this.accounts;
            if (this.searchQuery) {
                const q = this.searchQuery.toLowerCase();
                result = result.filter(a => a.name.toLowerCase().includes(q) || (a.category && a.category.toLowerCase().includes(q)));
            }
            if (this.categoryFilter) {
                result = result.filter(a => a.category === this.categoryFilter);
            }
            this.filteredAccounts = result;
        },

        categorySuggestions() {
            const input = (this.accountForm.category || '').toLowerCase();
            if (!input) return this.allCategories.slice(0, 8);
            return this.allCategories.filter(c => c.toLowerCase().includes(input)).slice(0, 8);
        },

        formatMoney(val) {
            if (val == null) return '—';
            const num = Number(val);
            if (isNaN(num)) return '—';
            const fixed = Math.round(num * 100) / 100;
            return fixed.toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
        },

        async api(url, options = {}) {
            const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
            if (!res.ok) throw new Error(await res.text());
            if (res.status === 204) return null;
            return res.json();
        },

        async loadSummary() {
            try { this.summary = await this.api(`/api/networth/summary?period=${this.period}`); } catch (e) { console.error(e); }
        },

        async loadAccounts() {
            try {
                this.accounts = await this.api('/api/accounts');
                this.allCategories = [...new Set(this.accounts.map(a => a.category).filter(Boolean))].sort();
                this.filterAccounts();
            } catch (e) { console.error(e); }
        },

        async toggleBalanceHistory(accountId) {
            if (this.expandedAccount === accountId) {
                this.expandedAccount = null;
                return;
            }
            this.expandedAccount = accountId;
            try {
                const balances = await this.api(`/api/balances/account/${accountId}`);
                this.balanceHistories[accountId] = balances;
            } catch (e) { console.error(e); }
        },

        openAccountForm(acc = null) {
            this.editingAccount = acc;
            if (acc) {
                this.accountForm = { name: acc.name, category: acc.category, currency: acc.currency, note: acc.note || '' };
            } else {
                this.accountForm = { name: '', category: '', currency: 'RUB', note: '' };
            }
            this.accountModal = true;
        },

        editAccount(acc) { this.openAccountForm(acc); },

        async saveAccount() {
            try {
                if (this.editingAccount) {
                    await this.api(`/api/accounts/${this.editingAccount.id}`, { method: 'PUT', body: JSON.stringify(this.accountForm) });
                } else {
                    await this.api('/api/accounts', { method: 'POST', body: JSON.stringify(this.accountForm) });
                }
                this.accountModal = false;
                this.editingAccount = null;
                await this.loadAccounts();
                await this.loadSummary();
                this.$nextTick(() => {
                    requestAnimationFrame(() => {
                        if (this.activeTab === 'overview') this.loadAllOverviewCharts();
                    });
                });
            } catch (e) { alert('Ошибка: ' + e.message); }
        },

        async deleteAccount(id) {
            if (!confirm('Удалить счёт и все записи баланса?')) return;
            try {
                await this.api(`/api/accounts/${id}`, { method: 'DELETE' });
                this.expandedAccount = null;
                delete this.balanceHistories[id];
                await this.loadAccounts();
                await this.loadSummary();
                this.$nextTick(() => {
                    requestAnimationFrame(() => {
                        if (this.activeTab === 'overview') this.loadAllOverviewCharts();
                    });
                });
            } catch (e) { alert('Ошибка: ' + e.message); }
        },

        openBalanceForm(acc) {
            this.selectedAccount = acc;
            this.balanceFormMode = 'new';
            this.editingBalanceId = null;
            this.balanceForm = { date: new Date().toISOString().slice(0, 10), amount: '' };
            this.balanceModal = true;
        },

        editBalance(b) {
            this.selectedAccount = this.accounts.find(a => a.id === b.account_id);
            this.balanceFormMode = 'edit';
            this.editingBalanceId = b.id;
            this.balanceForm = { date: b.date, amount: String(b.amount) };
            this.balanceModal = true;
        },

        async saveBalance() {
            try {
                if (this.balanceFormMode === 'edit' && this.editingBalanceId) {
                    await this.api(`/api/balances/${this.editingBalanceId}`, {
                        method: 'PUT',
                        body: JSON.stringify({ date: this.balanceForm.date, amount: parseFloat(this.balanceForm.amount) }),
                    });
                } else {
                    await this.api('/api/balances', {
                        method: 'POST',
                        body: JSON.stringify({ account_id: this.selectedAccount.id, date: this.balanceForm.date, amount: parseFloat(this.balanceForm.amount) }),
                    });
                }
                this.balanceModal = false;
                this.editingBalanceId = null;
                if (this.selectedAccount && this.expandedAccount === this.selectedAccount.id) {
                    await this.toggleBalanceHistory(this.selectedAccount.id);
                }
                await this.loadAccounts();
                await this.loadSummary();
                this.$nextTick(() => {
                    requestAnimationFrame(() => {
                        if (this.activeTab === 'overview') this.loadAllOverviewCharts();
                    });
                });
            } catch (e) { alert('Ошибка: ' + e.message); }
        },

        async deleteBalance(balanceId, accountId) {
            if (!confirm('Удалить запись баланса?')) return;
            try {
                await this.api(`/api/balances/${balanceId}`, { method: 'DELETE' });
                if (this.expandedAccount === accountId) {
                    await this.toggleBalanceHistory(accountId);
                }
                await this.loadAccounts();
                await this.loadSummary();
                this.$nextTick(() => {
                    requestAnimationFrame(() => {
                        if (this.activeTab === 'overview') this.loadAllOverviewCharts();
                    });
                });
            } catch (e) { alert('Ошибка: ' + e.message); }
        },

        destroyChart(key) {
            if (this.charts[key]) {
                this.charts[key].destroy();
                delete this.charts[key];
            }
        },

        colorsLight: ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#be185d', '#52525b'],
        colorsDark: ['#58a6ff', '#3fb950', '#d2991d', '#f85149', '#bc8cff', '#39d2c0', '#f778ba', '#8b949e'],

        getColors() { return this.dark ? this.colorsDark : this.colorsLight; },
        gridColor() { return this.dark ? '#21262d' : '#e5e5e5'; },
        textColor() { return this.dark ? '#8b949e' : '#777777'; },
        accentColor() { return this.dark ? '#e6edf3' : '#1a1a1a'; },
        surfaceColor() { return this.dark ? '#161b22' : '#ffffff'; },
        greenColor() { return this.dark ? '#3fb950' : '#16a34a'; },
        redColor() { return this.dark ? '#f85149' : '#dc2626'; },
        blueColor() { return this.dark ? '#58a6ff' : '#2563eb'; },
        orangeColor() { return this.dark ? '#d2991d' : '#d97706'; },
        purpleColor() { return this.dark ? '#bc8cff' : '#7c3aed'; },

        async loadHistoryChart() {
            const key = 'history';
            if (this.chartLock[key]) return;
            this.chartLock[key] = true;
            this.destroyChart(key);
            await this.$nextTick();

            try {
                const data = await this.api(`/api/networth/history?months=${this.periodToMonths()}`);
                const canvas = document.getElementById('historyChart');
                if (!canvas || !data.length) { this.chartLock[key] = false; return; }

                const ctx = canvas.getContext('2d');
                const colors = this.getColors();

                if (this.historyStacked && data[0].by_category) {
                    const categories = [...new Set(data.flatMap(d => Object.keys(d.by_category)))];
                    const datasets = categories.map((cat, i) => ({
                        label: cat,
                        data: data.map(d => d.by_category[cat] || 0),
                        backgroundColor: colors[i % colors.length],
                        borderColor: colors[i % colors.length],
                        borderWidth: 1,
                        fill: false,
                        tension: 0.2,
                        pointRadius: 0,
                        pointHoverRadius: 4,
                    }));
                    this.charts[key] = new Chart(ctx, {
                        type: 'line',
                        data: { labels: data.map(d => d.date), datasets },
                        options: this.baseLineOptions(true),
                    });
                } else {
                    this.charts[key] = new Chart(ctx, {
                        type: 'line',
                        data: {
                            labels: data.map(d => d.date),
                            datasets: [{
                                label: 'Капитал',
                                data: data.map(d => d.total),
                                borderColor: this.blueColor(),
                                backgroundColor: this.dark ? 'rgba(88,166,255,0.06)' : 'rgba(37,99,235,0.06)',
                                fill: true,
                                tension: 0.25,
                                pointRadius: 0,
                                pointHoverRadius: 5,
                                pointHoverBackgroundColor: this.blueColor(),
                                borderWidth: 2,
                            }],
                        },
                        options: this.baseLineOptions(false),
                    });
                }
            } catch (e) { console.error(e); }
            finally { this.chartLock[key] = false; }
        },

        async loadWaterfallChart() {
            const key = 'waterfall';
            if (this.chartLock[key]) return;
            this.chartLock[key] = true;
            this.destroyChart(key);
            await this.$nextTick();

            try {
                const breakdown = await this.api('/api/networth/breakdown?by=category');
                const canvas = document.getElementById('waterfallChart');
                if (!canvas || !breakdown.length) { this.chartLock[key] = false; return; }

                const ctx = canvas.getContext('2d');
                const colors = this.getColors();

                const labels = [];
                const data = [];
                const bgColors = [];
                let running = 0;

                breakdown.forEach((item, i) => {
                    labels.push(item.label);
                    data.push(item.amount);
                    running += item.amount;
                    bgColors.push(colors[i % colors.length]);
                });

                labels.push('Итого');
                data.push(running);
                bgColors.push(this.blueColor());

                this.charts[key] = new Chart(ctx, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [{
                            data: data,
                            backgroundColor: bgColors,
                            borderWidth: 0,
                        }],
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                backgroundColor: this.surfaceColor(),
                                titleColor: this.accentColor(),
                                bodyColor: this.textColor(),
                                borderColor: this.gridColor(),
                                borderWidth: 1,
                                callbacks: {
                                    label: (ctx) => {
                                        const label = ctx.label === 'Итого' ? 'Общий капитал' : ctx.label;
                                        return ` ${label}: ${this.formatMoney(ctx.raw)}`;
                                    },
                                },
                            },
                        },
                        scales: {
                            x: { ticks: { color: this.textColor(), font: { size: 10 } }, grid: { display: false } },
                            y: { ticks: { color: this.textColor(), font: { size: 10 }, callback: v => this.formatMoney(v) }, grid: { color: this.gridColor() } },
                        },
                    },
                });
            } catch (e) { console.error(e); }
            finally { this.chartLock[key] = false; }
        },

        async loadBreakdownChart() {
            const key = 'breakdown';
            if (this.chartLock[key]) return;
            this.chartLock[key] = true;
            this.destroyChart(key);
            await this.$nextTick();

            try {
                const data = await this.api('/api/networth/breakdown?by=category');
                const canvas = document.getElementById('breakdownChart');
                if (!canvas || !data.length) { this.chartLock[key] = false; return; }

                const ctx = canvas.getContext('2d');
                this.charts[key] = new Chart(ctx, {
                    type: 'doughnut',
                    data: {
                        labels: data.map(d => d.label),
                        datasets: [{
                            data: data.map(d => d.amount),
                            backgroundColor: this.getColors(),
                            borderColor: this.surfaceColor(),
                            borderWidth: 3,
                            hoverBorderColor: this.gridColor(),
                        }],
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '58%',
                        plugins: {
                            legend: {
                                position: 'bottom',
                                labels: { color: this.textColor(), padding: 16, usePointStyle: true, pointStyleWidth: 8, font: { size: 11 } },
                            },
                            tooltip: {
                                backgroundColor: this.surfaceColor(),
                                titleColor: this.accentColor(),
                                bodyColor: this.textColor(),
                                borderColor: this.gridColor(),
                                borderWidth: 1,
                                callbacks: {
                                    label: (ctx) => {
                                        const pct = data[ctx.dataIndex].percentage.toFixed(1);
                                        return ` ${ctx.label}: ${this.formatMoney(ctx.raw)} (${pct}%)`;
                                    },
                                },
                            },
                        },
                    },
                });
            } catch (e) { console.error(e); }
            finally { this.chartLock[key] = false; }
        },

        async loadMonthlyMiniChart() {
            const key = 'monthlyMini';
            if (this.chartLock[key]) return;
            this.chartLock[key] = true;
            this.destroyChart(key);
            await this.$nextTick();

            try {
                const data = await this.api('/api/networth/monthly-change?months=6');
                const canvas = document.getElementById('monthlyMiniChart');
                if (!canvas || !data.length) { this.chartLock[key] = false; return; }

                const ctx = canvas.getContext('2d');
                this.charts[key] = new Chart(ctx, {
                    type: 'bar',
                    data: {
                        labels: data.map(d => d.month),
                        datasets: [{
                            data: data.map(d => d.change),
                            backgroundColor: data.map(d => d.change >= 0 ? this.greenColor() : this.redColor()),
                            borderWidth: 0,
                        }],
                    },
                    options: this.baseBarOptions(false),
                });
            } catch (e) { console.error(e); }
            finally { this.chartLock[key] = false; }
        },

        async loadMonthlyChart() {
            const key = 'monthly';
            if (this.chartLock[key]) return;
            this.chartLock[key] = true;
            this.destroyChart(key);
            await this.$nextTick();

            try {
                const data = await this.api('/api/networth/monthly-change?months=12');
                const canvas = document.getElementById('monthlyChart');
                if (!canvas || !data.length) { this.chartLock[key] = false; return; }

                const ctx = canvas.getContext('2d');
                this.charts[key] = new Chart(ctx, {
                    type: 'bar',
                    data: {
                        labels: data.map(d => d.month),
                        datasets: [
                            { label: 'Прирост', data: data.map(d => d.inflow), backgroundColor: this.greenColor(), borderWidth: 0 },
                            { label: 'Снижение', data: data.map(d => -d.outflow), backgroundColor: this.redColor(), borderWidth: 0 },
                        ],
                    },
                    options: this.baseBarOptions(true),
                });
            } catch (e) { console.error(e); }
            finally { this.chartLock[key] = false; }
        },

        async loadCurrencyChart() {
            const key = 'currency';
            if (this.chartLock[key]) return;
            this.chartLock[key] = true;
            this.destroyChart(key);
            await this.$nextTick();

            try {
                const data = await this.api('/api/networth/breakdown?by=currency');
                const canvas = document.getElementById('currencyChart');
                if (!canvas || !data.length) { this.chartLock[key] = false; return; }

                const ctx = canvas.getContext('2d');
                this.charts[key] = new Chart(ctx, {
                    type: 'bar',
                    data: {
                        labels: data.map(d => d.label),
                        datasets: [{
                            data: data.map(d => d.amount),
                            backgroundColor: this.getColors(),
                            borderWidth: 0,
                        }],
                    },
                    options: this.baseBarOptions(false, true),
                });
            } catch (e) { console.error(e); }
            finally { this.chartLock[key] = false; }
        },

        async loadCategoryBarChart() {
            const key = 'categoryBar';
            if (this.chartLock[key]) return;
            this.chartLock[key] = true;
            this.destroyChart(key);
            await this.$nextTick();

            try {
                const data = await this.api('/api/networth/breakdown?by=category');
                const canvas = document.getElementById('categoryBarChart');
                if (!canvas || !data.length) { this.chartLock[key] = false; return; }

                const ctx = canvas.getContext('2d');
                this.charts[key] = new Chart(ctx, {
                    type: 'bar',
                    data: {
                        labels: data.map(d => d.label),
                        datasets: [{
                            data: data.map(d => d.amount),
                            backgroundColor: this.getColors(),
                            borderWidth: 0,
                        }],
                    },
                    options: this.baseBarOptions(false, false, data),
                });
            } catch (e) { console.error(e); }
            finally { this.chartLock[key] = false; }
        },

        baseLineOptions(showLegend) {
            return {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: showLegend ? {
                        labels: { color: this.textColor(), usePointStyle: true, pointStyleWidth: 8, font: { size: 11 }, padding: 16 },
                    } : { display: false },
                    tooltip: {
                        backgroundColor: this.surfaceColor(),
                        titleColor: this.accentColor(),
                        bodyColor: this.textColor(),
                        borderColor: this.gridColor(),
                        borderWidth: 1,
                    },
                },
                scales: {
                    x: { ticks: { color: this.textColor(), font: { size: 10 } }, grid: { display: false } },
                    y: {
                        ticks: { color: this.textColor(), font: { size: 10 }, callback: v => this.formatMoney(v) },
                        grid: { color: this.gridColor() },
                    },
                },
            };
        },

        baseBarOptions(showLegend, horizontal = false, breakdownData = null) {
            const opts = {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: horizontal ? 'y' : 'x',
                plugins: {
                    legend: showLegend ? {
                        labels: { color: this.textColor(), usePointStyle: true, pointStyleWidth: 8, font: { size: 11 } },
                    } : { display: false },
                    tooltip: {
                        backgroundColor: this.surfaceColor(),
                        titleColor: this.accentColor(),
                        bodyColor: this.textColor(),
                        borderColor: this.gridColor(),
                        borderWidth: 1,
                        callbacks: {
                            label: (ctx) => {
                                if (ctx.dataset.label) {
                                    return ` ${ctx.dataset.label}: ${this.formatMoney(Math.abs(ctx.raw))}`;
                                }
                                if (breakdownData && breakdownData[ctx.dataIndex]) {
                                    const pct = breakdownData[ctx.dataIndex].percentage.toFixed(1);
                                    return ` ${this.formatMoney(ctx.raw)} (${pct}%)`;
                                }
                                return ` ${this.formatMoney(ctx.raw)}`;
                            },
                        },
                    },
                },
            };
            if (horizontal) {
                opts.scales = {
                    x: { ticks: { color: this.textColor(), font: { size: 10 }, callback: v => this.formatMoney(v) }, grid: { color: this.gridColor() } },
                    y: { ticks: { color: this.textColor(), font: { size: 11 } }, grid: { display: false } },
                };
            } else {
                opts.scales = {
                    x: { ticks: { color: this.textColor(), font: { size: 10 } }, grid: { display: false } },
                    y: { ticks: { color: this.textColor(), font: { size: 10 }, callback: v => this.formatMoney(v) }, grid: { color: this.gridColor() } },
                };
            }
            return opts;
        },

        periodToMonths() {
            const map = { '1m': 1, '3m': 3, '6m': 6, '1y': 12, 'all': 120 };
            return map[this.period] || 12;
        },
    };
}
