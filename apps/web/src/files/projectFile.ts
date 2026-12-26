import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { newId } from '../model/regions';
import { sampleIds } from '../model/project';
import type { Project, SampleData } from '../model/types';
import { decodeFloatWav, encodeWav } from './wav';

/** A `.openriff` file is a zip with the project and its audio as plain WAV files. */
export function packProject(project: Project, samples: ReadonlyMap<string, SampleData>) {
  const files: Zippable = { 'project.json': strToU8(JSON.stringify(project, null, 1)) };
  for (const id of sampleIds(project)) {
    const s = samples.get(id);
    if (s) files[`samples/${id}.wav`] = [encodeWav(s, 'float'), { level: 1 }];
  }
  return zipSync(files);
}

export function unpackProject(data: ArrayBuffer): { project: Project; samples: Map<string, SampleData> } {
  let files;
  try {
    files = unzipSync(new Uint8Array(data));
  } catch {
    throw new Error("This isn't an OpenRiff project file.");
  }
  if (!files['project.json']) throw new Error("This isn't an OpenRiff project file.");
  const project = JSON.parse(strFromU8(files['project.json'])) as Project;
  if (project.format !== 1 || !Array.isArray(project.tracks)) {
    throw new Error('This project was made with a newer version of OpenRiff.');
  }
  const samples = new Map<string, SampleData>();
  for (const id of sampleIds(project)) {
    const file = files[`samples/${id}.wav`];
    if (file) samples.set(id, decodeFloatWav(file));
  }
  // A new id, so opening a shared file never overwrites a local project.
  return { project: { ...project, id: newId() }, samples };
}
