export async function postJson(url, payload, signal) {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Run failed.');
    return data;
}
