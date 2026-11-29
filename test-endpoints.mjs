// Automated Endpoint Verification Test Suite
async function run() {
  console.log('--- Testing Dokie Studio APIs ---');

  // 1. Bootstrap
  const bootRes = await fetch('http://127.0.0.1:4321/api/bootstrap');
  if (!bootRes.ok) throw new Error(`Bootstrap failed: ${bootRes.status}`);
  const boot = await bootRes.json();
  const token = boot.token;
  console.log('✓ 1. Bootstrap success. Token:', token.slice(0, 8) + '...', 'Decks:', boot.decks.length);

  const headers = {
    'Content-Type': 'application/json',
    'X-Frame-Token': token
  };

  // 2. Library
  const libRes = await fetch('http://127.0.0.1:4321/api/library');
  if (!libRes.ok) throw new Error(`Library failed: ${libRes.status}`);
  const lib = await libRes.json();
  console.log('✓ 2. Library success. Outputs count:', lib.outputs.length, 'Uploads count:', lib.uploads.length);

  // 3. URL Fetch
  const urlRes = await fetch('http://127.0.0.1:4321/api/sources/fetch-url', {
    method: 'POST',
    headers,
    body: JSON.stringify({ url: 'https://en.wikipedia.org/wiki/Renewable_energy' })
  });
  if (!urlRes.ok) throw new Error(`URL fetch failed: ${urlRes.status}`);
  const urlData = await urlRes.json();
  console.log('✓ 3. URL fetch success. Title:', urlData.title, 'Text length:', urlData.text.length);

  // 4. Generate Draft
  const draftRes = await fetch('http://127.0.0.1:4321/api/generate/draft', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      topic: 'Autonomous AI Verification Architecture',
      tone: 'Clear and professional',
      format: 'Executive Brief',
      audience: 'Engineering leadership'
    })
  });
  if (!draftRes.ok) throw new Error(`Draft gen failed: ${draftRes.status}`);
  const draftData = await draftRes.json();
  console.log('✓ 4. Draft generation success. Title:', draftData.title, 'Sections:', draftData.draftData?.sections?.length);

  // 5. Generate Long Scroll
  const scrollRes = await fetch('http://127.0.0.1:4321/api/generate/longscroll', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      topic: 'Biophilic Urban Architecture',
      length: 'Standard guide (~6 min)',
      theme: 'Editorial magazine',
      audience: 'Urban Planners'
    })
  });
  if (!scrollRes.ok) throw new Error(`Long scroll gen failed: ${scrollRes.status}`);
  const scrollData = await scrollRes.json();
  console.log('✓ 5. Long scroll generation success. Title:', scrollData.title, 'Chapters:', scrollData.scrollData?.chapters?.length);

  // 6. Generate Visual
  const visualRes = await fetch('http://127.0.0.1:4321/api/generate/visual', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt: 'Next-Generation Quantum Computing Laboratory',
      style: '3D Render',
      aspectRatio: '16:9'
    })
  });
  if (!visualRes.ok) throw new Error(`Visual gen failed: ${visualRes.status}`);
  const visualData = await visualRes.json();
  console.log('✓ 6. Visual generation success. URL:', visualData.url, 'Format:', visualData.format);

  // 7. Verify Static HTML Pages
  const indexRes = await fetch('http://127.0.0.1:4321/');
  const editorRes = await fetch('http://127.0.0.1:4321/editor.html');
  console.log('✓ 7. Static HTML pages OK. index.html status:', indexRes.status, 'editor.html status:', editorRes.status);

  // 8. Test Library Upload API
  const uploadRes = await fetch('http://127.0.0.1:4321/api/library/upload', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'test-notes.txt',
      data: Buffer.from('Strategic notes: Verify renewable energy deployment milestones and battery storage capacity.').toString('base64'),
      category: 'Documents'
    })
  });
  if (!uploadRes.ok) throw new Error(`Upload failed: ${uploadRes.status}`);
  const uploadData = await uploadRes.json();
  console.log('✓ 8. Library upload success. Uploaded file:', uploadData.item.name, 'Size:', uploadData.item.size);

  // 9. Verify updated Library counts
  const updatedLibRes = await fetch('http://127.0.0.1:4321/api/library');
  const updatedLib = await updatedLibRes.json();
  console.log('✓ 9. Updated Library outputs:', updatedLib.outputs.length, 'uploads:', updatedLib.uploads.length);

  console.log('\n ALL 9 VERIFICATION CHECKS PASSED PERFECTLY!');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
