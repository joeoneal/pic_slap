document.addEventListener('DOMContentLoaded', function() {

    // --- DOM References ---
    const photoDesk = document.getElementById('photo-desk');
    const uploadForm = document.getElementById('upload-form');
    const fileInput = document.getElementById('file-input');
    const clearDeskButton = document.getElementById('clear-desk-button');

    // --- State Variables ---
    let highestZ = 0;       
    let activePhoto = null;   
    let action = null;        
    let dragOffsetX = 0, dragOffsetY = 0;
    let rotateCenterX = 0, rotateCenterY = 0, startAngle = 0, startRotation = 0;

    // --- Core Functions ---

    function loadPhotos() {
        fetch('/api/photos') 
            .then(function(response) {
                if (!response.ok) throw new Error('Network response was not ok');
                return response.json();
            })
            .then(function(photos) {
                photoDesk.innerHTML = '';
                let maxZ = 0;
                photos.forEach(function(photo) {
                    createPhotoElement(photo);
                    if (photo.z_index > maxZ) maxZ = photo.z_index;
                });
                highestZ = maxZ;
            })
            .catch(function(error) { console.error('Error loading photos:', error); });
    }

    function createPhotoElement(photo) {
        const div = document.createElement('div');
        div.className = 'polaroid';
        div.dataset.id = photo.id;
        div.style.left = photo.x + 'px';
        div.style.top = photo.y + 'px';
        div.style.transform = 'rotate(' + photo.rotation + 'deg)';
        div.style.zIndex = photo.z_index;

        const img = document.createElement('img');
        img.src = '/uploads/' + photo.filename;
        img.alt = 'Uploaded photo';
        
        div.appendChild(img);
        photoDesk.appendChild(div);
        div.addEventListener('mousedown', startAction);
    }

    function handleUpload(event) {
        event.preventDefault();
        const files = fileInput.files;
        if (files.length === 0) return;

        // --- NEW: Get desk dimensions ---
        const deskRect = photoDesk.getBoundingClientRect();
        const deskWidth = deskRect.width;
        const deskHeight = deskRect.height;
        
        // Approx photo dimensions from CSS (padding + size)
        const photoWidth = 200 + 10 + 10; // img.width + paddingL + paddingR
        const photoHeight = 200 + 10 + 50; // img.height + paddingTop + paddingBottom
        const margin = 20; // Don't spawn right on the edge
        // --- END NEW ---

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            
            // --- NEW: Calculate centered position ---
            const maxX = deskWidth - photoWidth - margin;
            const maxY = deskHeight - photoHeight - margin;
            
            // Calculate random position within the desk boundaries
            let newX = Math.floor(Math.random() * (maxX - margin)) + margin;
            let newY = Math.floor(Math.random() * (maxY - margin)) + margin;
            let newRotation = (Math.random() * 50 - 25).toFixed(2); // -25 to +25 deg
            
            // Clamp values to ensure they are never negative
            if (newX < margin) newX = margin;
            if (newY < margin) newY = margin;
            // --- END NEW ---

            const formData = new FormData();
            formData.append('file', file);
            
            // --- NEW: Append position data to the form ---
            formData.append('x', newX);
            formData.append('y', newY);
            formData.append('rotation', newRotation);
            // --- END NEW ---

            fetch('/api/upload', {
                method: 'POST',
                body: formData
            })
            .then(function(response) {
                if (!response.ok) {
                    return response.json().then(function(err) {
                        throw new Error('Upload failed for ' + file.name + ': ' + (err.error || response.statusText));
                    });
                }
                return response.json();
            })
            .then(function(newPhoto) {
                createPhotoElement(newPhoto); 
                highestZ = newPhoto.z_index;
            })
            .catch(function(error) { console.error('Error uploading file:', error); });
        }
        uploadForm.reset();
    }

    function clearDesk() {
        const confirmed = confirm('Are you sure you want to clear the entire desk? This will delete all images.');
        if (!confirmed) return;
        
        fetch('/api/photos/all', { method: 'DELETE' })
        .then(function(response) {
            if (!response.ok) throw new Error('Failed to clear desk');
            return response.json();
        })
        .then(function(data) {
            if (data.success) {
                photoDesk.innerHTML = '';
                highestZ = 0;
            } else {
                console.error('Server failed to clear desk:', data.error);
            }
        })
        .catch(function(error) { console.error('Error clearing desk:', error); });
    }

    // --- Interaction (Drag/Rotate) Functions ---

    function startAction(event) {
        event.preventDefault();
        activePhoto = event.currentTarget;
        highestZ++;
        activePhoto.style.zIndex = highestZ;

        if (event.shiftKey) {
            action = 'rotate';
            activePhoto.classList.add('rotating');
            const rect = activePhoto.getBoundingClientRect();
            rotateCenterX = rect.left + rect.width / 2;
            rotateCenterY = rect.top + rect.height / 2;
            const currentAngle = Math.atan2(event.clientY - rotateCenterY, event.clientX - rotateCenterX) * (180 / Math.PI);
            startAngle = currentAngle;
            const transform = activePhoto.style.transform;
            const rotMatch = transform.match(/rotate\(([^)]+)deg\)/);
            startRotation = rotMatch ? parseFloat(rotMatch[1]) : 0;
        } else {
            action = 'drag';
            activePhoto.classList.add('dragging');
            const deskRect = photoDesk.getBoundingClientRect();
            const photoRect = activePhoto.getBoundingClientRect();
            dragOffsetX = event.clientX - (photoRect.left - deskRect.left);
            dragOffsetY = event.clientY - (photoRect.top - deskRect.top);
        }
        document.addEventListener('mousemove', moveAction);
        document.addEventListener('mouseup', stopAction);
    }

    function moveAction(event) {
        if (!activePhoto) return;
        if (action === 'drag') {
            const deskRect = photoDesk.getBoundingClientRect();
            let newX = event.clientX - deskRect.left - dragOffsetX;
            let newY = event.clientY - deskRect.top - dragOffsetY;
            activePhoto.style.left = newX + 'px';
            activePhoto.style.top = newY + 'px';
        } else if (action === 'rotate') {
            const currentAngle = Math.atan2(event.clientY - rotateCenterY, event.clientX - rotateCenterX) * (180 / Math.PI);
            const angleDiff = currentAngle - startAngle;
            const newRotation = startRotation + angleDiff;
            activePhoto.style.transform = 'rotate(' + newRotation + 'deg)';
        }
    }

    function stopAction(event) {
        if (!activePhoto) return;
        activePhoto.classList.remove('dragging', 'rotating');
        document.removeEventListener('mousemove', moveAction);
        document.removeEventListener('mouseup', stopAction);
        savePhotoState(activePhoto);
        activePhoto = null;
        action = null;
    }

    function savePhotoState(photoElement) {
        const id = photoElement.dataset.id;
        const transform = photoElement.style.transform;
        const rotMatch = transform.match(/rotate\(([^)]+)deg\)/);
        const rotation = rotMatch ? parseFloat(rotMatch[1]) : 0;
        
        const dataToSave = {
            x: parseInt(photoElement.style.left, 10),
            y: parseInt(photoElement.style.top, 10),
            rotation: rotation,
            z_index: parseInt(photoElement.style.zIndex, 10)
        };

        fetch('/api/photos/' + id, { 
            method: 'PUT',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(dataToSave)
        })
        .then(function(response) { return response.json(); })
        .then(function(result) {
            if (!result.success) console.error('Failed to save photo state');
        })
        .catch(function(error) { console.error('Error saving photo state:', error); });
    }

    // --- Initialization ---
    uploadForm.addEventListener('submit', handleUpload);
    clearDeskButton.addEventListener('click', clearDesk);
    loadPhotos(); 
});