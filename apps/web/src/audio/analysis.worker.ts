import type { SampleData } from '../model/types';
import { analyze } from './analysis';

self.onmessage = ({ data }: MessageEvent<SampleData>) => self.postMessage(analyze(data.channels, data.rate));
