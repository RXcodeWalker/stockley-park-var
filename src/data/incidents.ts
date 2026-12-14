import { VarIncident } from '../types/var';
import { INCIDENTS_PART_1 } from './incidentsPart1';
import { INCIDENTS_PART_2 } from './incidentsPart2';
import { INCIDENTS_PART_3 } from './incidentsPart3';
import { INCIDENTS_PART_4 } from './incidentsPart4';

export const INCIDENTS: VarIncident[] = [
  ...INCIDENTS_PART_1,
  ...INCIDENTS_PART_2,
  ...INCIDENTS_PART_3,
  ...INCIDENTS_PART_4,
].sort((a, b) => a.index - b.index);

export function getIncidentById(id: string): VarIncident {
  const found = INCIDENTS.find((incident) => incident.id === id);
  if (found) return found;
  if (INCIDENTS.length > 0) return INCIDENTS[0];
  throw new Error(`Incident not found: ${id}`);
}
