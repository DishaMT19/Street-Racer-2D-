// API helper functions to interact with the Flask server endpoints

const API = {
    // Register a new user
    async register(username, password) {
        try {
            const response = await fetch('/api/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Registration failed');
            return data;
        } catch (error) {
            console.error('API Register Error:', error.message);
            throw error;
        }
    },

    // Login a user
    async login(username, password) {
        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Login failed');
            return data;
        } catch (error) {
            console.error('API Login Error:', error.message);
            throw error;
        }
    },

    // Logout the current user
    async logout() {
        try {
            const response = await fetch('/api/logout', { method: 'POST' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Logout failed');
            return data;
        } catch (error) {
            console.error('API Logout Error:', error.message);
            throw error;
        }
    },

    // Get current user profile details
    async getUserInfo() {
        try {
            const response = await fetch('/api/user/info');
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Failed to fetch user info');
            return data;
        } catch (error) {
            console.error('API GetUserInfo Error:', error.message);
            throw error;
        }
    },

    // Submit a completed race score and coin payout
    async submitScore(score, coinsEarned, carUsed) {
        try {
            const response = await fetch('/api/score/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ score, coins_earned: coinsEarned, car_used: carUsed })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Score submission failed');
            return data;
        } catch (error) {
            console.error('API SubmitScore Error:', error.message);
            throw error;
        }
    },

    // Buy / Unlock a new vehicle
    async buyCar(carId) {
        try {
            const response = await fetch('/api/garage/buy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ car_id: carId })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Vehicle purchase failed');
            return data;
        } catch (error) {
            console.error('API BuyCar Error:', error.message);
            throw error;
        }
    },

    // Select active vehicle
    async selectCar(carId) {
        try {
            const response = await fetch('/api/garage/select', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ car_id: carId })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Vehicle selection failed');
            return data;
        } catch (error) {
            console.error('API SelectCar Error:', error.message);
            throw error;
        }
    },

    // Purchase an upgrade level for speed, accel, handling or nitro
    async upgradeCar(carId, stat) {
        try {
            const response = await fetch('/api/garage/upgrade', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ car_id: carId, stat })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Upgrade failed');
            return data;
        } catch (error) {
            console.error('API UpgradeCar Error:', error.message);
            throw error;
        }
    },

    // Fetch top 10 player records
    async getLeaderboard() {
        try {
            const response = await fetch('/api/leaderboard');
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Failed to retrieve leaderboard');
            return data;
        } catch (error) {
            console.error('API GetLeaderboard Error:', error.message);
            throw error;
        }
    }
};
