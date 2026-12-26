import { studio, useStudio } from '../studio';
import { IconButton } from './common';

/** Buttons that act on the selected regions. */
export function RegionTools() {
  const count = useStudio((s) => s.selection.size);
  return (
    <div className="pill" role="toolbar" aria-label="Region tools">
      <IconButton icon="slice" label="Slice at playhead" shortcut="S" onClick={() => studio.sliceAtPlayhead()} />
      <IconButton icon="duplicate" label="Duplicate region" shortcut="Ctrl+D" disabled={!count} onClick={() => studio.duplicateSelected()} />
      <IconButton icon="merge" label="Merge selected regions" shortcut="Ctrl+J" disabled={count < 2} onClick={() => void studio.mergeSelected()} />
      <IconButton icon="trash" label="Delete region" shortcut="Del" disabled={!count} onClick={() => studio.deleteSelected()} />
    </div>
  );
}
