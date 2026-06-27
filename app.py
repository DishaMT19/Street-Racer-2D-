import os
import sqlite3
import hashlib
from flask import Flask, render_template, request, jsonify, session, send_from_directory

app = Flask(__name__, template_folder='templates', static_folder='static')
app.secret_key = 'street_racer_secret_synthwave_key_2026'

DB_FILE = 'street_racer.db'

# Define cars and their base stats
CAR_DEFAULTS = {
    'neon_cruiser': {'cost': 0, 'speed': 2, 'accel': 2, 'handling': 3, 'nitro': 2},
    'cyber_drift': {'cost': 200, 'speed': 3, 'accel': 2, 'handling': 5, 'nitro': 2},
    'viper_synth': {'cost': 500, 'speed': 3, 'accel': 5, 'handling': 3, 'nitro': 3},
    'apex_interceptor': {'cost': 1000, 'speed': 5, 'accel': 4, 'handling': 2, 'nitro': 4}
}

UPGRADE_COSTS = {
    1: 50,
    2: 100,
    3: 200,
    4: 400
}

def get_db_connection():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Create Users table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            coins INTEGER DEFAULT 100,
            selected_car TEXT DEFAULT 'neon_cruiser',
            high_score INTEGER DEFAULT 0
        )
    ''')
    
    # Create Garage table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS garage (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            car_id TEXT NOT NULL,
            unlocked INTEGER DEFAULT 0,
            speed_level INTEGER DEFAULT 1,
            accel_level INTEGER DEFAULT 1,
            handling_level INTEGER DEFAULT 1,
            nitro_level INTEGER DEFAULT 1,
            FOREIGN KEY (user_id) REFERENCES users (id),
            UNIQUE(user_id, car_id)
        )
    ''')
    
    # Create Scores table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            score INTEGER NOT NULL,
            car_used TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )
    ''')
    
    conn.commit()
    conn.close()

# Initialize DB on start
init_db()

def hash_password(password):
    return hashlib.sha256(password.encode('utf-8')).hexdigest()

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()
    
    if not username or not password:
        return jsonify({'error': 'Username and password are required'}), 400
        
    if len(username) < 3 or len(password) < 4:
        return jsonify({'error': 'Username must be >= 3 chars, password >= 4 chars'}), 400

    password_hash = hash_password(password)
    
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO users (username, password_hash, coins, selected_car) VALUES (?, ?, ?, ?)",
            (username, password_hash, 100, 'neon_cruiser')
        )
        user_id = cursor.lastrowid
        
        # Unlock the starting car in the garage
        cursor.execute(
            "INSERT INTO garage (user_id, car_id, unlocked, speed_level, accel_level, handling_level, nitro_level) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (user_id, 'neon_cruiser', 1, 1, 1, 1, 1)
        )
        
        # Add locked placeholders for other cars
        for car_id in CAR_DEFAULTS:
            if car_id != 'neon_cruiser':
                cursor.execute(
                    "INSERT INTO garage (user_id, car_id, unlocked, speed_level, accel_level, handling_level, nitro_level) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (user_id, car_id, 0, 1, 1, 1, 1)
                )
                
        conn.commit()
        
        session['user_id'] = user_id
        session['username'] = username
        
        return jsonify({'success': 'User registered successfully', 'username': username})
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Username already exists'}), 409
    finally:
        conn.close()

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()
    
    if not username or not password:
        return jsonify({'error': 'Username and password are required'}), 400
        
    password_hash = hash_password(password)
    
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, username FROM users WHERE username = ? AND password_hash = ?", (username, password_hash))
    user = cursor.fetchone()
    conn.close()
    
    if user:
        session['user_id'] = user['id']
        session['username'] = user['username']
        return jsonify({'success': 'Logged in successfully', 'username': user['username']})
    else:
        return jsonify({'error': 'Invalid username or password'}), 401

@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': 'Logged out successfully'})

@app.route('/api/user/info', methods=['GET'])
def user_info():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401
        
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Get user profile
    cursor.execute("SELECT username, coins, selected_car, high_score FROM users WHERE id = ?", (session['user_id'],))
    user = cursor.fetchone()
    
    if not user:
        conn.close()
        return jsonify({'error': 'User not found'}), 404
        
    # Get garage info
    cursor.execute("SELECT car_id, unlocked, speed_level, accel_level, handling_level, nitro_level FROM garage WHERE user_id = ?", (session['user_id'],))
    garage_rows = cursor.fetchall()
    conn.close()
    
    garage_data = {}
    for row in garage_rows:
        garage_data[row['car_id']] = {
            'unlocked': bool(row['unlocked']),
            'speed_level': row['speed_level'],
            'accel_level': row['accel_level'],
            'handling_level': row['handling_level'],
            'nitro_level': row['nitro_level']
        }
        
    return jsonify({
        'username': user['username'],
        'coins': user['coins'],
        'selected_car': user['selected_car'],
        'high_score': user['high_score'],
        'garage': garage_data,
        'car_metadata': CAR_DEFAULTS
    })

@app.route('/api/score/submit', methods=['POST'])
def submit_score():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401
        
    data = request.json or {}
    score = data.get('score', 0)
    coins_earned = data.get('coins_earned', 0)
    car_used = data.get('car_used', 'neon_cruiser')
    
    if not isinstance(score, int) or score < 0:
        return jsonify({'error': 'Invalid score'}), 400
        
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Get current high score
    cursor.execute("SELECT high_score, coins FROM users WHERE id = ?", (session['user_id'],))
    user = cursor.fetchone()
    
    is_new_high = False
    new_high_score = user['high_score']
    if score > user['high_score']:
        is_new_high = True
        new_high_score = score
        cursor.execute("UPDATE users SET high_score = ? WHERE id = ?", (score, session['user_id']))
        
    # Give user coins earned in this run
    new_coins = user['coins'] + coins_earned
    cursor.execute("UPDATE users SET coins = ? WHERE id = ?", (new_coins, session['user_id']))
    
    # Log score run
    cursor.execute("INSERT INTO scores (user_id, score, car_used) VALUES (?, ?, ?)", (session['user_id'], score, car_used))
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': 'Score submitted',
        'is_new_high': is_new_high,
        'current_high': new_high_score,
        'coins_earned': coins_earned,
        'total_coins': new_coins
    })

@app.route('/api/garage/buy', methods=['POST'])
def buy_car():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401
        
    data = request.json or {}
    car_id = data.get('car_id', '')
    
    if car_id not in CAR_DEFAULTS:
        return jsonify({'error': 'Invalid car ID'}), 400
        
    cost = CAR_DEFAULTS[car_id]['cost']
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Check if already unlocked and check user coins
    cursor.execute("SELECT coins FROM users WHERE id = ?", (session['user_id'],))
    user = cursor.fetchone()
    
    cursor.execute("SELECT unlocked FROM garage WHERE user_id = ? AND car_id = ?", (session['user_id'], car_id))
    garage_item = cursor.fetchone()
    
    if not garage_item:
        conn.close()
        return jsonify({'error': 'Garage entry not found'}), 404
        
    if garage_item['unlocked']:
        conn.close()
        return jsonify({'error': 'Car already unlocked'}), 400
        
    if user['coins'] < cost:
        conn.close()
        return jsonify({'error': 'Not enough coins'}), 400
        
    # Deduct coins and unlock car
    new_coins = user['coins'] - cost
    cursor.execute("UPDATE users SET coins = ? WHERE id = ?", (new_coins, session['user_id']))
    cursor.execute("UPDATE garage SET unlocked = 1 WHERE user_id = ? AND car_id = ?", (session['user_id'], car_id))
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': f'{car_id} unlocked!',
        'total_coins': new_coins
    })

@app.route('/api/garage/select', methods=['POST'])
def select_car():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401
        
    data = request.json or {}
    car_id = data.get('car_id', '')
    
    if car_id not in CAR_DEFAULTS:
        return jsonify({'error': 'Invalid car ID'}), 400
        
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Verify user owns it
    cursor.execute("SELECT unlocked FROM garage WHERE user_id = ? AND car_id = ?", (session['user_id'], car_id))
    garage_item = cursor.fetchone()
    
    if not garage_item or not garage_item['unlocked']:
        conn.close()
        return jsonify({'error': 'Car is not unlocked yet'}), 400
        
    cursor.execute("UPDATE users SET selected_car = ? WHERE id = ?", (car_id, session['user_id']))
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': f'{car_id} selected',
        'selected_car': car_id
    })

@app.route('/api/garage/upgrade', methods=['POST'])
def upgrade_car():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401
        
    data = request.json or {}
    car_id = data.get('car_id', '')
    stat = data.get('stat', '')  # 'speed', 'accel', 'handling', 'nitro'
    
    if car_id not in CAR_DEFAULTS:
        return jsonify({'error': 'Invalid car ID'}), 400
        
    if stat not in ['speed', 'accel', 'handling', 'nitro']:
        return jsonify({'error': 'Invalid stat'}), 400
        
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Get current level and user coins
    cursor.execute("SELECT coins FROM users WHERE id = ?", (session['user_id'],))
    user = cursor.fetchone()
    
    stat_column = f"{stat}_level"
    cursor.execute(f"SELECT unlocked, {stat_column} FROM garage WHERE user_id = ? AND car_id = ?", (session['user_id'], car_id))
    garage_item = cursor.fetchone()
    
    if not garage_item:
        conn.close()
        return jsonify({'error': 'Garage entry not found'}), 404
        
    if not garage_item['unlocked']:
        conn.close()
        return jsonify({'error': 'Car is locked, cannot upgrade'}), 400
        
    current_level = garage_item[stat_column]
    if current_level >= 5:
        conn.close()
        return jsonify({'error': 'Stat already at maximum level'}), 400
        
    cost = UPGRADE_COSTS[current_level]
    if user['coins'] < cost:
        conn.close()
        return jsonify({'error': 'Not enough coins'}), 400
        
    # Deduct coins and upgrade stat
    new_coins = user['coins'] - cost
    new_level = current_level + 1
    
    cursor.execute("UPDATE users SET coins = ? WHERE id = ?", (new_coins, session['user_id']))
    cursor.execute(f"UPDATE garage SET {stat_column} = ? WHERE user_id = ? AND car_id = ?", (new_level, session['user_id'], car_id))
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': f'{stat.capitalize()} upgraded to level {new_level}!',
        'total_coins': new_coins,
        'new_level': new_level
    })

@app.route('/api/leaderboard', methods=['GET'])
def get_leaderboard():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Query top 10 scores with user details
    cursor.execute('''
        SELECT u.username, s.score, s.car_used, s.timestamp 
        FROM scores s
        JOIN users u ON s.user_id = u.id
        ORDER BY s.score DESC
        LIMIT 10
    ''')
    rows = cursor.fetchall()
    conn.close()
    
    leaderboard = []
    for row in rows:
        leaderboard.append({
            'username': row['username'],
            'score': row['score'],
            'car_used': row['car_used'],
            'timestamp': row['timestamp']
        })
        
    return jsonify(leaderboard)

if __name__ == '__main__':
    # Standard Flask listener
    app.run(host='127.0.0.1', port=5000, debug=True)
