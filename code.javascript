// Replace with your Replicate API token
const REPLICATE_API_TOKEN = 'YOUR_REPLICATE_TOKEN_HERE'; // Get from replicate.com/account/api-tokens

let originalImageDataUrl = '';
let animeImageDataUrl = '';
let scene, camera, renderer, mesh;

// DOM Elements
const uploadInput = document.getElementById('imageUpload');
const styleSelect = document.getElementById('styleSelect');
const convertBtn = document.getElementById('convertBtn');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const results = document.getElementById('results');
const originalImg = document.getElementById('originalImg');
const threeJsContainer = document.getElementById('threeJsContainer');
const downloadOriginal = document.getElementById('downloadOriginal');
const downloadAnime = document.getElementById('downloadAnime');

// Event Listeners
uploadInput.addEventListener('change', handleUpload);
convertBtn.addEventListener('click', handleConvert);
styleSelect.addEventListener('change', toggleConvertBtn);
downloadOriginal.addEventListener('click', () => downloadImage(originalImageDataUrl, 'original.png'));
downloadAnime.addEventListener('click', () => downloadImage(animeImageDataUrl, 'anime.png'));

function toggleConvertBtn() {
    convertBtn.disabled = !originalImageDataUrl || !styleSelect.value;
}

function handleUpload(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            originalImageDataUrl = e.target.result;
            originalImg.src = originalImageDataUrl;
            results.classList.remove('hidden');
            toggleConvertBtn();
        };
        reader.readAsDataURL(file);
    }
}

async function handleConvert() {
    if (!REPLICATE_API_TOKEN || REPLICATE_API_TOKEN === 'YOUR_REPLICATE_TOKEN_HERE') {
        showError('Please set your Replicate API token in script.js');
        return;
    }

    convertBtn.disabled = true;
    loading.classList.remove('hidden');
    error.classList.add('hidden');

    try {
        // Resize image for API (optional, to reduce cost/time)
        const resizedImg = await resizeImage(originalImageDataUrl, 512, 512);
        
        const formData = new FormData();
        formData.append('image', resizedImg);
        formData.append('style', styleSelect.value);

        const response = await fetch('https://api.replicate.com/v1/predictions', {
            method: 'POST',
            headers: {
                'Authorization': `Token ${REPLICATE_API_TOKEN}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                version: '351f1b3e3e2b3d3e3e2b3d3e3e2b3d3e3e2b3d3e', // AnimeGANv2 model version (check replicate.com/fofr/animegan-v2 for latest)
                input: {
                    image: originalImageDataUrl, // Use original for better quality
                    style: styleSelect.value
                }
            })
        });

        const prediction = await response.json();
        const pollResponse = await pollForResult(prediction.id);

        animeImageDataUrl = pollResponse.output[0]; // URL to converted image
        init3D(animeImageDataUrl);
        loading.classList.add('hidden');
        results.classList.remove('hidden');

    } catch (err) {
        showError('Conversion failed: ' + err.message + '. Check API token and internet.');
    } finally {
        convertBtn.disabled = false;
    }
}

async function pollForResult(predictionId) {
    let result;
    while (!result || result.status === 'starting' || result.status === 'processing') {
        const pollRes = await fetch(`https://api.replicate.com/v1/predictions/${predictionId}`, {
            headers: { 'Authorization': `Token ${REPLICATE_API_TOKEN}` }
        });
        result = await pollRes.json();
        if (result.status === 'failed') throw new Error(result.error);
        await new Promise(resolve => setTimeout(resolve, 2000)); // Poll every 2s
    }
    return result;
}

function showError(msg) {
    error.textContent = msg;
    error.classList.remove('hidden');
    loading.classList.add('hidden');
}

function downloadImage(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
}

// 3D Setup with Three.js
function init3D(imageUrl) {
    // Clear previous scene
    if (renderer) renderer.dispose();

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, threeJsContainer.clientWidth / threeJsContainer.clientHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(threeJsContainer.clientWidth, threeJsContainer.clientHeight);
    threeJsContainer.appendChild(renderer.domElement);

    // Load texture
    const textureLoader = new THREE.TextureLoader();
    textureLoader.load(imageUrl, (texture) => {
        const geometry = new THREE.PlaneGeometry(5, 3.5); // Plane for image
        const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
        mesh = new THREE.Mesh(geometry, material);
        scene.add(mesh);

        // Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        scene.add(ambientLight);
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(0, 1, 1);
        scene.add(directionalLight);

        camera.position.z = 5;
        animate();
    });

    // Mouse interaction for rotation
    let mouseDown = false, mouseX = 0;
    threeJsContainer.addEventListener('mousedown', (e) => { mouseDown = true; mouseX = e.clientX; });
    threeJsContainer.addEventListener('mouseup', () => mouseDown = false);
    threeJsContainer.addEventListener('mousemove', (e) => {
        if (mouseDown) {
            const deltaX = e.clientX - mouseX;
            mesh.rotation.y += deltaX * 0.01;
            mouseX = e.clientX;
        }
    });

    // Auto-rotate
    function animate() {
        requestAnimationFrame(animate);
        if (mesh) mesh.rotation.y += 0.005;
        renderer.render(scene, camera);
    }

    // Resize handler
    window.addEventListener('resize', () => {
        camera.aspect = threeJsContainer.clientWidth / threeJsContainer.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(threeJsContainer.clientWidth, threeJsContainer.clientHeight);
    });
}

// Helper: Resize image client-side (for preview)
function resizeImage(dataUrl, maxWidth, maxHeight) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            canvas.width = maxWidth;
            canvas.height = maxHeight;
            ctx.drawImage(img, 0, 0, maxWidth, maxHeight);
            resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.src = dataUrl;
    });
}
