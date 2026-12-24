const generateBtn = document.getElementById('generateBtn');
const topicInput = document.getElementById('topic');
const statusBox = document.getElementById('status');
const statusText = document.getElementById('statusText');
const downloadLink = document.getElementById('downloadLink');
const publishButtons = document.getElementById('publishButtons');

const STORAGE_KEY = 'yt_auto_current_run';

let pollInterval = null;

// عند تحميل الصفحة: استعادة الحالة المحفوظة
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

    // إلغاء أي استطلاع قديم
    if (pollInterval) clearInterval(pollInterval);

    try {
        const res = await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'فشل بدء التوليد');

        // حفظ run_id في التخزين المحلي
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ runId: data.run_id, topic }));
        statusText.textContent = '🔄 جاري التوليد... قد يستغرق الأمر دقيقتين.';
        pollStatus(data.run_id);
    } catch (err) {
        statusText.textContent = '❌ خطأ: ' + err.message;
    }
});

async function pollStatus(runId) {
    // إيقاف أي استطلاع سابق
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
                    downloadLink.href = `/api/download?run_id=${data.run_id}`;
                    downloadLink.classList.remove('hidden');
                    publishButtons.classList.remove('hidden');
                } else {
                    statusText.textContent = '❌ فشل التوليد على GitHub Actions.';
                }
            }
        } catch (err) {
            // لا نوقف الاستطلاع، قد يكون خطأ شبكة مؤقت
            console.warn('Polling error:', err);
        }
    };

    await check(); // فحص فوري
    pollInterval = setInterval(check, 5000); // كل 5 ثوانٍ (أسرع من 10)
}
