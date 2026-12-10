import { C } from './badgeArtKit';

/* Badge emblems, part 1 (MOM-7): Focus and Tasks. Monoline paths on a 48 x 48 grid, drawn in currentColor. */
export const ART_A = {
    // Focus
    'first-focus': ['M10 28v-4a14 14 0 0 1 28 0v4', 'M10 26h5v11h-5z', 'M33 26h5v11h-5z'],
    'focus-sessions-10': [C(24, 28, 12), 'M24 28l5-6', 'M20 9h8', 'M24 9v7', 'M35 14l2-2'],
    'full-pomodoro': [C(24, 27, 13), 'M24 14c-2-4-6-5-8-4', 'M24 14c2-4 6-5 8-4', 'M24 14v-4'],
    'deep-dive': ['M6 20q6-6 12 0t12 0t12 0', 'M6 29q6-6 12 0t12 0t12 0', 'M6 38q6-6 12 0t12 0t12 0', C(30, 10, 2), C(35, 14, 1.4)],
    'long-day': ['M12 32a12 12 0 0 1 24 0', 'M24 12v4', 'M10 18l3 3', 'M38 18l-3 3', 'M5 32h38', 'M12 38h24'],
    'focus-10h': ['M14 8h20', 'M14 40h20', 'M16 8c0 10 8 10 8 16s-8 6-8 16', 'M32 8c0 10-8 10-8 16s8 6 8 16'],
    'focus-50h': ['M6 36q5-18 14-14t8-12q10 4 8 20', 'M6 42h36', 'M10 38q6-4 12 0t12 0'],
    'focus-100h': ['M6 40l13-22 6 9 5-7 12 20z', 'M19 18l-4 7 4-2 3 3', 'M34 12l1.5-3 1.5 3-3-1.5z'],
    // Tasks
    'first-step': ['M16 32c-3-9 0-17 5-17s5 9 2 17z', 'M16 36h7', 'M30 40c-3-6 0-13 4-13s4 7 1 13z', 'M30 43h6'],
    'ten-tasks': [C(24, 24, 15), 'M16 24l6 6 11-12'],
    'hundred-tasks': ['M7 15l17-8 17 8z', 'M12 19v17', 'M20 19v17', 'M28 19v17', 'M36 19v17', 'M7 41h34'],
    'five-hundred-tasks': ['M10 12h28v22H10z', 'M10 26h28', 'M15 17h8v5h-8z', 'M27 17h8v5h-8z', C(17, 38, 3), C(31, 38, 3), 'M20 8h8'],
    'early-bird': ['M7 28c6-9 14-9 17 0 3-9 11-9 17 0', 'M24 28v9', 'M19 37h10', C(36, 12, 4), 'M36 5v1.5', 'M42 12h-1.5'],
    planner: ['M12 8h24v33H12z', 'M18 8V5h12v3', 'M18 19h12', 'M18 26h12', 'M18 33h7'],
    'big-day': ['M8 12h32v28H8z', 'M8 20h32', 'M16 8v8', 'M32 8v8', 'M17 30l5 5 9-9'],
    'time-blocker': ['M8 12h32v28H8z', 'M8 20h32', 'M16 8v8', 'M32 8v8', C(24, 31, 5.5), 'M24 28v3.5l2.5 1.5'],
};
