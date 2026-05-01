import os
import sqlite3
import random
from flask import (
    Flask,
    render_template,
    request,
    jsonify,
    send_from_directory,
    g
)
from werkzeug.utils import secure_filename

# --- Configuration ---
SERVER_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SERVER_DIR)
CLIENT_DIR = os.path.join(PROJECT_ROOT, 'client')
UPLOAD_FOLDER = os.path.join(SERVER_DIR, 'uploads')
DATABASE = os.path.join(SERVER_DIR, 'photos.db')

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif'}

# --- App Setup ---
app = Flask(
    __name__,
    template_folder=CLIENT_DIR,
    static_folder=CLIENT_DIR,
    static_url_path=''
)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['DATABASE'] = DATABASE

os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# --- Database Helpers ---
def get_db():
    db = getattr(g, '_database', None)
    if db is None:
        db = g._database = sqlite3.connect(app.config['DATABASE'])
        db.row_factory = sqlite3.Row
    return db

@app.teardown_appcontext
def close_connection(exception):
    db = getattr(g, '_database', None)
    if db is not None:
        db.close()

def init_db():
    with app.app_context():
        db = get_db()
        db.execute(
            '''
            CREATE TABLE IF NOT EXISTS photos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                x INTEGER NOT NULL,
                y INTEGER NOT NULL,
                rotation REAL NOT NULL,
                z_index INTEGER NOT NULL
            );
            '''
        )
        db.commit()
        print("Database initialized.")

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# --- Frontend Routes ---
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/uploads/<path:filename>')
def serve_uploads(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

# --- API Routes ---
@app.route('/api/photos', methods=['GET'])
def get_photos():
    db = get_db()
    cursor = db.execute('SELECT * FROM photos ORDER BY z_index ASC')
    photos = cursor.fetchall()
    photos_list = [dict(row) for row in photos]
    return jsonify(photos_list)

@app.route('/api/upload', methods=['POST'])
def upload_photo():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    if file and allowed_file(file.filename):
        filename = secure_filename(file.filename)
        save_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(save_path)
        
        db = get_db()
        max_z_result = db.execute('SELECT MAX(z_index) FROM photos').fetchone()
        max_z = max_z_result[0] if max_z_result[0] is not None else 0
        new_z = max_z + 1
        
        # --- MODIFIED ---
        # Get position from the client's form data
        # Provide a random fallback just in case
        new_x = request.form.get('x', random.randint(50, 600))
        new_y = request.form.get('y', random.randint(50, 400))
        new_rotation = request.form.get('rotation', random.uniform(-25.0, 25.0))
        # --- END MODIFIED ---
        
        cursor = db.execute(
            'INSERT INTO photos (filename, x, y, rotation, z_index) VALUES (?, ?, ?, ?, ?)',
            (filename, new_x, new_y, new_rotation, new_z)
        )
        db.commit()
        new_photo_id = cursor.lastrowid
        
        new_photo_data = {
            'id': new_photo_id, 'filename': filename, 'x': int(float(new_x)), 'y': int(float(new_y)),
            'rotation': float(new_rotation), 'z_index': new_z
        }
        return jsonify(new_photo_data), 201
    return jsonify({'error': 'File type not allowed'}), 400

@app.route('/api/photos/<int:photo_id>', methods=['PUT'])
def update_photo(photo_id):
    data = request.get_json()
    if not data:
        return jsonify({'error': 'No data provided'}), 400
    db = get_db()
    db.execute(
        'UPDATE photos SET x = ?, y = ?, rotation = ?, z_index = ? WHERE id = ?',
        (data.get('x'), data.get('y'), data.get('rotation'), data.get('z_index'), photo_id)
    )
    db.commit()
    return jsonify({'success': True, 'id': photo_id})

@app.route('/api/photos/all', methods=['DELETE'])
def delete_all_photos():
    db = get_db()
    db.execute('DELETE FROM photos')
    db.execute('UPDATE SQLITE_SEQUENCE SET seq = 0 WHERE name = "photos"')
    db.commit()
    
    try:
        for file in os.listdir(app.config['UPLOAD_FOLDER']):
            file_path = os.path.join(app.config['UPLOAD_FOLDER'], file)
            if os.path.isfile(file_path):
                os.remove(file_path)
    except Exception as e:
        print(f"Error clearing uploads folder: {e}")
        return jsonify({'error': 'Could not clear all files', 'details': str(e)}), 500

    return jsonify({'success': True, 'message': 'All photos and files cleared.'}), 200

# --- Run ---
if __name__ == '__main__':
    init_db()
    app.run(debug=True, port=5000)