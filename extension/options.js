if (new URLSearchParams(location.search).has('welcome')) {
  document.getElementById('sub').textContent =
    'Installed. Open Safari Settings → Extensions to switch it on, then click the toolbar button.';
}
