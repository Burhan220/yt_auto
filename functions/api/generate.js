export async function onRequestPost(context) {
    const { request, env } = context;
    const { topic } = await request.json();
    const githubToken = env.GITHUB_PAT;

    const url = 'https://api.github.com/repos/Burhan220/yt_auto/actions/workflows/auto_short.yml/dispatches';
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${githubToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main', inputs: { topic: topic || 'AUTO' } }),
    });

    if (!response.ok) {
        const errorText = await response.text();
        return new Response(JSON.stringify({ error: `GitHub API error: ${errorText}` }), { status: response.status });
    }

    await new Promise(r => setTimeout(r, 2000));
    const runsRes = await fetch('https://api.github.com/repos/Burhan220/yt_auto/actions/runs?per_page=1', {
        headers: { 'Authorization': `Bearer ${githubToken}` }
    });
    const runsData = await runsRes.json();
    const runId = runsData.workflow_runs?.[0]?.id || 'latest';

    return new Response(JSON.stringify({ run_id: runId }), { status: 200 });
}
