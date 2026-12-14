export interface StaffMember {
  id: string;
  username: string;
  password?: string;
  name: string;
  age?: number;
  address?: string;
  phone?: string;
  role: string;
  must_change_password?: boolean;
}

export interface Team {
  id: string;
  year: string;
  club: string;
  name: string;
}

export interface WeightRecord {
  date: string;
  weight: number;
}

export interface Player {
  id: string;
  teamId: string;
  name: string;
  age?: number | string;
  position: string;
  preferredFoot: string;
  birthDate?: string;
  notes?: string;
  photoUrl?: string;
  height?: number | string;
  weight?: number | string;
  weight_history?: WeightRecord[];
}

export interface IndividualEval {
  playerId: string;
  rating?: number;
  notes?: string;
  minutesPlayed?: number;
  status?: string;
  positives?: string;
  negatives?: string;
}

export interface MatchReport {
  id: string;
  teamId: string;
  date: string;
  opponent: string;
  oppTacticalSystem?: string;
  oppBehaviorWinning?: string;
  oppBehaviorLosing?: string;
  oppSubstitutions?: string;
  oppSetPieces?: string;
  oppFinalEval?: string;
  ownInitialSystem?: string;
  ownFinalSystem?: string;
  ownTeamPositives?: string;
  ownTeamNegatives?: string;
  goalsScored?: any;
  goalsConceded?: any;
  individualEvals?: IndividualEval[];
}

export interface ExercisePlan {
  id?: string;
  title?: string;
  name?: string;
  duration?: string;
  description?: string;
  board_image?: string;
}

export interface TrainingPlan {
  id: string;
  teamId: string;
  date: string;
  theme: string;
  exercises?: ExercisePlan[];
  finalAppreciation?: string;
  board_image?: string;
}

export interface TrainingEvaluation {
  id?: string;
  teamId?: string;
  date: string;
  playerId?: string;
  playerName?: string;
  attendance?: string;
  intensity?: number;
  focus?: number;
  notes?: string;
  evaluations?: any[];
  performance?: number;
  strengths?: string;
  weaknesses?: string;
  observations?: string;
}

export interface FutureOpponentScouting {
  id: string;
  teamId: string;
  opponentName: string;
  observationDate: string;
  tacticalModel?: string;
  behaviorWinning?: string;
  behaviorLosing?: string;
  substitutionsImpact?: string;
  setPieces?: string;
  setPiecesPhotoUrl?: string;
  strengths?: string;
  weaknesses?: string;
  strongPlayers?: string;
  weakPlayers?: string;
  observations?: string;
  attackingFormation?: string;
  defendingFormation?: string;
  formationBoardImage?: string;
  offensiveCorners?: string;
  defensiveCorners?: string;
  offensiveCornersPhotoUrl?: string;
  defensiveCornersPhotoUrl?: string;
}

export interface StartingPlayerPosition {
  playerId: string;
  playerName: string;
  photoUrl?: string;
  positionName: string; 
  x: number; 
  y: number; 
}

export interface MatchdayPlan {
  id: string;
  teamId: string;
  date: string;
  opponent: string;
  gameObjectives?: string;
  pressureType?: 'alta' | 'media' | 'baixa';
  pressureNotes?: string;
  warmupExercises?: ExercisePlan[];
  startingEleven?: StartingPlayerPosition[];
  offensiveCorners?: string;
  defensiveCorners?: string;
  offensiveCornersBoard?: string;
  defensiveCornersBoard?: string;
}

export interface PlayerWellness {
  id?: string;
  teamId: string;
  playerId: string;
  eventId: string;
  eventType: 'training' | 'match';
  eventDate: string;
  sleepQuality: number; // 1 a 5
  currentFeeling: number; // 1 a 5
  hasPain: boolean;
  painLocation?: string;
  painDetails?: string;
}