export function handleFsError(err, target = '') {
  const label = target ? `: ${target}` : '';
  if (err.code === 'ENOENT') {
    console.error(`❌ Not found${label}`);
  } else if (err.code === 'EACCES') {
    console.error(`❌ Permission denied${label}`);
  } else if (err.code === 'EISDIR') {
    console.error(`❌ Expected a file but got a directory${label}`);
  } else {
    console.error(`❌ Unexpected error${label}: ${err.message}`);
  }
}

export function fatalFsError(err, target = '') {
  handleFsError(err, target);
  process.exit(1);
}
