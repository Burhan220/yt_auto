const generateBtn = document.getElementById('generateBtn');
const topicInput = document.getElementById('topic');
const statusBox = document.getElementById('status');
const statusText = document.getElementById('statusText');
const downloadLink = document.getElementById('downloadLink');
const publishButtons = document.getElementById('publishButtons');

generateBtn.addEventListener('click', async () => {
    const topic = topicInput.value.trim() || 'AUTO';
    statusBox.classList.remove('hidden');
    downloadLink.classList.add('hidden');
    publishButtons.classList.add('hidden');
    statusText.textContent = '⏳ جاري إرسال الطلب إلى GitHub Actions...';

    try {
        const res = await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'فشل بدء التوليد');
        pollStatus(data.run_id);
    } catch (err) {
        statusText.textContent = '❌ خطأ: ' + err.message;
    }
});

async function pollStatus(runId) {
    statusText.textContent = '🔄 جاري التوليد... قد يستغرق الأمر دقيقتين.';
    const interval = setInterval(async () => {
        try {
            const res = await fetch(`/api/status?run_id=${runId}`);
            const data = await res.json();
            if (data.status === 'completed') {
                clearInterval(interval);
                if (data.conclusion === 'success') {
                    statusText.textContent = '✅ تم توليد الفيديو بنجاح!';
                    downloadLink.href = `/api/download?run_id=${data.run_id}`;
                    downloadLink.classList.remove('hidden');
                    publishButtons.classList.remove('hidden');
                } else {
                    statusText.textContent = '❌ فشل التوليد على GitHub Actions.';
                }
            }
        } catch (err) {
            clearInterval(interval);
            statusText.textContent = '❌ خطأ في الاتصال بالخادم.';
        }
    }, 5000);
}
