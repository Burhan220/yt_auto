const generateBtn = document.getElementById('generateBtn');
const topicInput = document.getElementById('topic');
const statusBox = document.getElementById('status');
const statusText = document.getElementById('statusText');
const downloadLink = document.getElementById('downloadLink');
const publishButtons = document.getElementById('publishButtons');

const STORAGE_KEY = 'yt_auto_current_run';
let pollInterval = null;

window.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            const state = JSON.parse(saved);
            if (state.runId) {
                statusBox.classList.remove('hidden');
                statusText.textContent = '🔄 استعادة حالة التوليد السابقة...';
                pollStatus(state.runId);
            }
        } catch (e) {}
    }
});

generateBtn.addEventListener('click', async () => {
    const topic = topicInput.value.trim() || 'AUTO';
    statusBox.classList.remove('hidden');
    downloadLink.classList.add('hidden');
    publishButtons.classList.add('hidden');
    statusText.textContent = '⏳ جاري إرسال الطلب...';

    if (pollInterval) clearInterval(pollInterval);

    try {
        const res = await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'فشل بدء التوليد');

        localStorage.setItem(STORAGE_KEY, JSON.stringify({ runId: data.run_id, topic }));
        statusText.textContent = '🔄 جاري التوليد... قد يستغرق الأمر دقيقتين.';
        pollStatus(data.run_id);
    } catch (err) {
        statusText.textContent = '❌ خطأ: ' + err.message;
    }
});

async function pollStatus(runId) {
    if (pollInterval) clearInterval(pollInterval);

    const check = async () => {
        try {
            const res = await fetch(`/api/status?run_id=${runId}`);
            if (!res.ok) throw new Error('فشل الاتصال بالخادم');
            const data = await res.json();

            if (data.status === 'completed') {
                clearInterval(pollInterval);
                localStorage.removeItem(STORAGE_KEY);
                if (data.conclusion === 'success') {
                    statusText.textContent = '✅ تم توليد الفيديو بنجاح!';
                    try {
                        const dlRes = await fetch(`/api/download?run_id=${data.run_id}`);
                        const dlData = await dlRes.json();
                        if (dlRes.ok && dlData.download_url) {
                            downloadLink.href = dlData.download_url;
                            downloadLink.target = '_blank';
                            downloadLink.classList.remove('hidden');
                        } else {
                            statusText.textContent = '⚠️ تم التوليد لكن تعذر جلب رابط التحميل';
                        }
                    } catch (e) {
                        statusText.textContent = '⚠️ خطأ في جلب رابط التحميل';
                    }
                    publishButtons.classList.remove('hidden');
                } else {
                    statusText.textContent = '❌ فشل التوليد على GitHub Actions.';
                }
            }
        } catch (err) {
            console.warn('Polling error:', err);
        }
    };

    await check();
    pollInterval = setInterval(check, 5000);
}
