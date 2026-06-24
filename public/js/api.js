const API = {
    token: localStorage.getItem('sps_jwt_token') || null,
    baseUrl: window.location.origin,

    setToken(token) {
        this.token = token;
        if (token) {
            localStorage.setItem('sps_jwt_token', token);
        } else {
            localStorage.removeItem('sps_jwt_token');
        }
    },

    getToken() {
        return this.token;
    },

    async request(endpoint, method = 'GET', data = null) {
        const url = `${this.baseUrl}${endpoint}`;
        const headers = {
            'Content-Type': 'application/json'
        };
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        const config = {
            method,
            headers
        };

        if (data) {
            config.body = JSON.stringify(data);
        }

        try {
            const response = await fetch(url, config);
            const resData = await response.json();
            if (!response.ok) {
                throw new Error(resData.error || 'API Request Failed');
            }
            return resData;
        } catch (error) {
            console.error(`API Error on ${endpoint}:`, error);
            throw error;
        }
    },

    async signup(username, password) {
        const res = await this.request('/api/auth/signup', 'POST', { username, password });
        if (res.token) this.setToken(res.token);
        return res;
    },

    async login(username, password) {
        const res = await this.request('/api/auth/login', 'POST', { username, password });
        if (res.token) this.setToken(res.token);
        return res;
    },

    async getMe() {
        return await this.request('/api/auth/me', 'GET');
    },

    async updateProfile(avatar, title) {
        return await this.request('/api/user/profile', 'PUT', { avatar, title });
    },

    async getDashboard() {
        return await this.request('/api/user/dashboard', 'GET');
    },

    async updateStats(result, move, xpEarned, opponentName, mode, roundsData) {
        return await this.request('/api/user/update-stats', 'POST', {
            result,
            move,
            xpEarned,
            opponentName,
            mode,
            roundsData
        });
    },

    async getLeaderboard() {
        return await this.request('/api/leaderboard', 'GET');
    }
};
