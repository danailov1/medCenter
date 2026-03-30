export const SERVICES = [
  {
    id: "srv-cardiology-consult",
    name: "Cardiology Consultation",
    category: "Cardiology",
    durationMinutes: 30,
    description: "Clinical assessment, ECG interpretation, and cardiovascular risk planning.",
    active: true,
  },
  {
    id: "srv-pediatrics-checkup",
    name: "Pediatrics Checkup",
    category: "Pediatrics",
    durationMinutes: 25,
    description: "Routine and preventive care for infants, children, and adolescents.",
    active: true,
  },
  {
    id: "srv-dermatology-screen",
    name: "Dermatology Screening",
    category: "Dermatology",
    durationMinutes: 20,
    description: "Skin condition diagnosis, treatment planning, and referral guidance.",
    active: true,
  },
  {
    id: "srv-lab-pack-basic",
    name: "Basic Lab Panel",
    category: "Diagnostics",
    durationMinutes: 15,
    description: "Blood count and metabolic panel with result explanation.",
    active: true,
  },
];

export const DOCTORS = [
  {
    id: "doc-petrov",
    fullName: "Dr. Ivan Petrov",
    specialties: ["Cardiology"],
    bio: "12 years in preventive cardiology and chronic care follow-up.",
    photoUrl: "",
    active: true,
  },
  {
    id: "doc-georgieva",
    fullName: "Dr. Elena Georgieva",
    specialties: ["Pediatrics"],
    bio: "Family-centered pediatric care with vaccination and growth monitoring.",
    photoUrl: "",
    active: true,
  },
  {
    id: "doc-nikolov",
    fullName: "Dr. Martin Nikolov",
    specialties: ["Dermatology"],
    bio: "Focused on diagnostic dermatology and long-term treatment planning.",
    photoUrl: "",
    active: true,
  },
];

export const WORKING_HOURS = [
  { doctorId: "doc-petrov", dayOfWeek: "Mon-Fri", startTime: "08:30", endTime: "16:30", breaks: ["12:00-12:30"] },
  { doctorId: "doc-georgieva", dayOfWeek: "Mon-Fri", startTime: "09:00", endTime: "17:00", breaks: ["13:00-13:30"] },
  { doctorId: "doc-nikolov", dayOfWeek: "Tue-Sat", startTime: "10:00", endTime: "18:00", breaks: ["14:00-14:30"] },
];
