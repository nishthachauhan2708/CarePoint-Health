
import React, { useState, useEffect } from 'react';
import {
  CalendarCheck, Clock, FileText, CheckCircle2, User,
  Plus, Trash2, Activity, Stethoscope, Save, ClipboardList,
  Pill, CalendarDays, RefreshCw
} from 'lucide-react';
import { api } from '../../services/api';
import {
  Appointment,
  Prescription,
  ConsultationNote,
  MedicationItem,
  Doctor,
  DoctorAvailability
} from '../../types';
import { Sidebar } from '../../components/common/Sidebar';
import { useAuth } from '../../context/AuthContext';

const DAYS = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday',
  'Friday', 'Saturday', 'Sunday'
];

export const DoctorDashboard: React.FC = () => {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState('schedule');
  const [doctorProfile, setDoctorProfile] = useState<Doctor | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [consultations, setConsultations] = useState<ConsultationNote[]>([]);
  const [availability, setAvailability] = useState<DoctorAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingAvailability, setSavingAvailability] = useState(false);

  const [selectedAppt, setSelectedAppt] = useState<Appointment | null>(null);

  // Consultation modal
  const [isConsultModalOpen, setIsConsultModalOpen] = useState(false);
  const [vitals, setVitals] = useState({
    blood_pressure: '120/80 mmHg',
    pulse_rate: '72 bpm',
    temperature: '98.4 F',
    spo2: '99%',
    weight: '70 kg'
  });
  const [clinicalImpression, setClinicalImpression] = useState('');
  const [followUp, setFollowUp] = useState('');

  // Prescription modal
  const [isPrescriptionModalOpen, setIsPrescriptionModalOpen] = useState(false);
  const [diagnosis, setDiagnosis] = useState('');
  const [additionalAdvice, setAdditionalAdvice] = useState('');
  const [medications, setMedications] = useState<MedicationItem[]>([
    {
      medicine_name: '',
      dosage: '',
      frequency: '1-0-1 (Twice daily)',
      duration: '5 days',
      instructions: 'After meals'
    }
  ]);

  // Load appointments and associated clinical records
  const loadAppointments = async (doctorId: number) => {
    const data = await api.appointments.getAll({
      doctor_id: doctorId
    });

    setAppointments(data);

    const [prescriptionResults, consultationResults] = await Promise.all([
      Promise.all(
        data.map(async (appt) => {
          try {
            return await api.prescriptions.getByAppointment(appt.id);
          } catch {
            return null;
          }
        })
      ),
      Promise.all(
        data.map(async (appt) => {
          try {
            return await api.consultations.getByAppointment(appt.id);
          } catch {
            return null;
          }
        })
      )
    ]);

    setPrescriptions(
      prescriptionResults.filter(
        (item): item is Prescription => item !== null
      )
    );

    setConsultations(
      consultationResults.filter(
        (item): item is ConsultationNote => item !== null
      )
    );
  };

  // Find the doctor's actual profile ID using the logged-in user ID
  useEffect(() => {
    let mounted = true;

    const initializeDashboard = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const doctors = await api.doctors.getAll();

        const profile = doctors.find(
          (doctor) => doctor.user_id === user.id
        );

        if (!profile) {
          console.error('No doctor profile is linked to this account.');
          return;
        }

        if (!mounted) return;

        setDoctorProfile(profile);
        setAvailability(profile.availabilities || []);

        await loadAppointments(profile.id);
      } catch (error) {
        console.error('Failed to load doctor dashboard:', error);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initializeDashboard();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const refreshData = async () => {
    if (!doctorProfile) return;

    try {
      await loadAppointments(doctorProfile.id);
    } catch (error) {
      console.error('Failed to refresh dashboard:', error);
    }
  };

  const handleUpdateStatus = async (apptId: number, newStatus: any) => {
    try {
      await api.appointments.updateStatus(apptId, newStatus);
      await refreshData();
    } catch (error: any) {
      alert(error.response?.data?.detail || 'Failed to update appointment status.');
    }
  };

  const handleAddMedicationRow = () => {
    setMedications((previous) => [
      ...previous,
      {
        medicine_name: '',
        dosage: '',
        frequency: '1-0-0 (Morning)',
        duration: '7 days',
        instructions: 'After meals'
      }
    ]);
  };

  const handleRemoveMedicationRow = (index: number) => {
    setMedications((previous) => previous.filter((_, i) => i !== index));
  };

  const handleMedicationChange = (
    index: number,
    field: keyof MedicationItem,
    value: string
  ) => {
    setMedications((previous) =>
      previous.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  };

  const handleSubmitConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppt) return;

    try {
      await api.consultations.record({
        appointment_id: selectedAppt.id,
        clinical_impression: clinicalImpression,
        vital_signs: vitals,
        follow_up_recommendation: followUp
      });

      alert('Consultation notes and patient vitals saved successfully!');
      setIsConsultModalOpen(false);
      setClinicalImpression('');
      setFollowUp('');
      await refreshData();
    } catch (error: any) {
      alert(error.response?.data?.detail || 'Failed to record consultation.');
    }
  };

  const handleSubmitPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppt) return;

    const validMedications = medications.filter(
      (item) => item.medicine_name.trim() !== ''
    );

    if (validMedications.length === 0) {
      alert('Please add at least one medicine.');
      return;
    }

    try {
      await api.prescriptions.create({
        appointment_id: selectedAppt.id,
        diagnosis,
        medications: validMedications,
        additional_advice: additionalAdvice
      });

      alert('Electronic prescription generated successfully!');
      setIsPrescriptionModalOpen(false);
      setDiagnosis('');
      setAdditionalAdvice('');
      setMedications([{
        medicine_name: '',
        dosage: '',
        frequency: '1-0-1 (Twice daily)',
        duration: '5 days',
        instructions: 'After meals'
      }]);

      await refreshData();
    } catch (error: any) {
      alert(error.response?.data?.detail || 'Failed to issue prescription.');
    }
  };

  // Update one day's schedule without losing the other days
  const updateAvailability = (
    day: string,
    field: keyof DoctorAvailability,
    value: string | number | boolean
  ) => {
    if (!doctorProfile) return;

    setAvailability((previous) => {
      const existing = previous.find((item) => item.day_of_week === day);

      if (existing) {
        return previous.map((item) =>
          item.day_of_week === day
            ? { ...item, [field]: value }
            : item
        );
      }

      return [
        ...previous,
        {
          id: 0,
          doctor_id: doctorProfile.id,
          day_of_week: day,
          start_time: '09:00',
          end_time: '17:00',
          slot_duration_minutes: 30,
          is_available: true,
          [field]: value
        } as DoctorAvailability
      ];
    });
  };

  const handleSaveAvailability = async () => {
    if (!doctorProfile) return;

    setSavingAvailability(true);

    try {
      // Send all seven days because backend replaces the existing schedule.
      const completeSchedule = DAYS.map((day) => {
        const item = availability.find((a) => a.day_of_week === day);

        return {
          day_of_week: day,
          start_time: item?.start_time || '09:00',
          end_time: item?.end_time || '17:00',
          slot_duration_minutes: item?.slot_duration_minutes || 30,
          is_available: item?.is_available ?? false
        };
      });

      const saved = await api.doctors.setAvailability(
        doctorProfile.id,
        completeSchedule
      );

      setAvailability(saved);
      alert('Weekly availability saved successfully!');
    } catch (error: any) {
      alert(error.response?.data?.detail || 'Failed to save availability.');
    } finally {
      setSavingAvailability(false);
    }
  };

  const today = new Date().toISOString().split('T')[0];

  const completedCount = appointments.filter(
    (a) => a.status === 'completed'
  ).length;

  const waitingCount = appointments.filter(
    (a) => a.status === 'confirmed' || a.status === 'pending'
  ).length;

  const todayAppointments = appointments.filter(
    (a) => a.appointment_date?.split('T')[0] === today
  );

  const selectedDayAvailability = (day: string) => {
    return availability.find((item) => item.day_of_week === day);
  };

  const tabTitle: Record<string, string> = {
    schedule: "Today's Schedule",
    consultations: 'Consultations & Notes',
    prescriptions: 'Prescriptions',
    availability: 'Weekly Availability'
  };

  return (
    <div className="flex bg-slate-50 min-h-[calc(100vh-4rem)]">
      <Sidebar currentTab={activeTab} onTabChange={setActiveTab} />

      <main className="flex-1 p-6 lg:p-8 overflow-y-auto">
        <div className="max-w-7xl mx-auto space-y-6">

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Doctor Clinical Console
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Welcome, {user?.full_name}. Manage your patients and clinical records.
              </p>
            </div>

            <span className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Doctor OPD Console
            </span>
          </div>

          {loading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
              <RefreshCw className="w-7 h-7 text-teal-600 animate-spin mx-auto mb-3" />
              <p className="text-sm text-slate-500">Loading doctor dashboard...</p>
            </div>
          ) : !doctorProfile ? (
            <div className="bg-white rounded-xl border border-rose-200 p-8 text-center">
              <Stethoscope className="w-9 h-9 text-rose-500 mx-auto mb-3" />
              <h3 className="font-bold text-slate-800">Doctor profile not found</h3>
              <p className="text-sm text-slate-500 mt-1">
                This account is not linked to a doctor profile. Please contact the administrator.
              </p>
            </div>
          ) : (
            <>
              {/* Quick Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-500 font-medium">Assigned Patients</span>
                    <div className="text-2xl font-black text-slate-900">{appointments.length}</div>
                  </div>
                  <CalendarCheck className="w-6 h-6 text-teal-600" />
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-500 font-medium">In Waiting Queue</span>
                    <div className="text-2xl font-black text-amber-600">{waitingCount}</div>
                  </div>
                  <Clock className="w-6 h-6 text-amber-600" />
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-500 font-medium">Completed Appointments</span>
                    <div className="text-2xl font-black text-emerald-600">{completedCount}</div>
                  </div>
                  <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                </div>
              </div>

              {/* Active Tab Heading */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {tabTitle[activeTab] || 'Doctor Dashboard'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {activeTab === 'schedule' && 'Review and manage your patient appointments.'}
                    {activeTab === 'consultations' && 'View recorded consultation notes and clinical findings.'}
                    {activeTab === 'prescriptions' && 'Review prescriptions issued to your patients.'}
                    {activeTab === 'availability' && 'Manage your weekly consultation timings.'}
                  </p>
                </div>

                <button
                  onClick={refreshData}
                  className="flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>

              {/* TAB 1: SCHEDULE */}
              {activeTab === 'schedule' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-white rounded-xl border border-slate-200 p-4">
                      <p className="text-xs text-slate-500">Today's Appointments</p>
                      <p className="text-2xl font-bold text-teal-700 mt-1">
                        {todayAppointments.length}
                      </p>
                    </div>
                    <div className="bg-white rounded-xl border border-slate-200 p-4">
                      <p className="text-xs text-slate-500">Total Prescriptions Issued</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1">
                        {prescriptions.length}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="p-5 border-b border-slate-100">
                      <h3 className="font-bold text-slate-900 text-sm">Patient Appointment Schedule</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Appointments assigned to your doctor profile
                      </p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="p-3">Queue #</th>
                            <th className="p-3">Patient Details</th>
                            <th className="p-3">Date & Time</th>
                            <th className="p-3">Symptoms</th>
                            <th className="p-3">Status</th>
                            <th className="p-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {appointments.map((appt) => (
                            <tr key={appt.id} className="hover:bg-slate-50">
                              <td className="p-3 font-bold text-teal-700">#{appt.queue_number}</td>
                              <td className="p-3">
                                <div className="font-semibold text-slate-900">{appt.patient_name || 'Patient'}</div>
                                <div className="text-[10px] text-slate-400">{appt.patient_uhid || 'UHID unavailable'}</div>
                              </td>
                              <td className="p-3">
                                <div>{appt.appointment_date}</div>
                                <div className="text-slate-500">{appt.time_slot}</div>
                              </td>
                              <td className="p-3 text-slate-600 max-w-xs truncate">
                                {appt.symptoms || 'General Check-up'}
                              </td>
                              <td className="p-3">
                                <span className={`px-2 py-1 rounded-full text-[10px] font-semibold uppercase ${appt.status === 'completed' ? 'bg-emerald-100 text-emerald-800' :
                                  appt.status === 'confirmed' ? 'bg-teal-100 text-teal-800' :
                                    appt.status === 'cancelled' ? 'bg-rose-100 text-rose-800' :
                                      'bg-amber-100 text-amber-800'
                                  }`}>
                                  {appt.status}
                                </span>
                              </td>
                              <td className="p-3 text-right whitespace-nowrap space-x-1">
                                {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                                  <button
                                    onClick={() => handleUpdateStatus(appt.id, 'confirmed')}
                                    className="px-2 py-1 bg-teal-50 text-teal-700 rounded hover:bg-teal-100"
                                  >
                                    Call Patient
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setSelectedAppt(appt);
                                    setIsConsultModalOpen(true);
                                  }}
                                  className="px-2 py-1 bg-slate-100 text-slate-700 rounded hover:bg-slate-200"
                                >
                                  Notes
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedAppt(appt);
                                    setIsPrescriptionModalOpen(true);
                                  }}
                                  className="px-2 py-1 bg-teal-600 text-white rounded hover:bg-teal-700"
                                >
                                  Issue Rx
                                </button>
                              </td>
                            </tr>
                          ))}

                          {appointments.length === 0 && (
                            <tr>
                              <td colSpan={6} className="text-center py-10 text-slate-400">
                                No appointments assigned to you currently.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CONSULTATIONS */}
              {activeTab === 'consultations' && (
                <div className="space-y-4">
                  {consultations.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
                      <ClipboardList className="w-9 h-9 text-slate-300 mx-auto mb-3" />
                      <h3 className="font-semibold text-slate-800">No consultation notes yet</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Consultation records will appear here after you save patient notes.
                      </p>
                    </div>
                  ) : (
                    consultations.map((note) => {
                      const appt = appointments.find(
                        (item) => item.id === note.appointment_id
                      );

                      return (
                        <div key={note.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                          <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                            <div>
                              <h3 className="font-bold text-slate-900">
                                {note.patient_name || appt?.patient_name || 'Patient'}
                              </h3>
                              <p className="text-xs text-slate-500 mt-1">
                                Appointment #{note.appointment_id}
                                {appt ? ` • ${appt.appointment_date}` : ''}
                              </p>
                            </div>
                            <span className="text-xs text-teal-700 bg-teal-50 px-3 py-1 rounded-full h-fit">
                              Consultation Recorded
                            </span>
                          </div>

                          <div className="mt-4">
                            <p className="text-xs font-semibold text-slate-500 uppercase">Clinical Impression</p>
                            <p className="text-sm text-slate-800 mt-1 whitespace-pre-wrap">
                              {note.clinical_impression}
                            </p>
                          </div>

                          {note.vital_signs && (
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-4">
                              {Object.entries(note.vital_signs).map(([key, value]) => (
                                <div key={key} className="bg-slate-50 rounded-lg p-3">
                                  <p className="text-[10px] text-slate-500 capitalize">
                                    {key.replace(/_/g, ' ')}
                                  </p>
                                  <p className="text-xs font-semibold text-slate-800 mt-1">
                                    {value || '—'}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}

                          {note.follow_up_recommendation && (
                            <div className="mt-4 p-3 bg-amber-50 rounded-lg">
                              <p className="text-xs font-semibold text-amber-800">Follow-up Recommendation</p>
                              <p className="text-xs text-amber-900 mt-1">
                                {note.follow_up_recommendation}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 3: PRESCRIPTIONS */}
              {activeTab === 'prescriptions' && (
                <div className="space-y-4">
                  {prescriptions.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
                      <Pill className="w-9 h-9 text-slate-300 mx-auto mb-3" />
                      <h3 className="font-semibold text-slate-800">No prescriptions issued yet</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Prescriptions you create will be listed here.
                      </p>
                    </div>
                  ) : (
                    prescriptions.map((prescription) => (
                      <div key={prescription.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div>
                            <h3 className="font-bold text-slate-900">
                              {prescription.patient_name || 'Patient'}
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              {prescription.patient_uhid || `Appointment #${prescription.appointment_id}`}
                            </p>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                            Issued
                          </span>
                        </div>

                        <div className="mt-4 p-3 bg-teal-50 rounded-lg">
                          <p className="text-[10px] uppercase font-semibold text-teal-700">Diagnosis</p>
                          <p className="text-sm font-semibold text-slate-900 mt-1">
                            {prescription.diagnosis}
                          </p>
                        </div>

                        <div className="mt-4">
                          <h4 className="text-xs font-bold text-slate-700 mb-2">Prescribed Medicines</h4>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                              <thead className="bg-slate-50 text-slate-500">
                                <tr>
                                  <th className="p-2">Medicine</th>
                                  <th className="p-2">Dosage</th>
                                  <th className="p-2">Frequency</th>
                                  <th className="p-2">Duration</th>
                                  <th className="p-2">Instructions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(prescription.medications || []).map((med, index) => (
                                  <tr key={index} className="border-t border-slate-100">
                                    <td className="p-2 font-semibold">{med.medicine_name}</td>
                                    <td className="p-2">{med.dosage}</td>
                                    <td className="p-2">{med.frequency}</td>
                                    <td className="p-2">{med.duration}</td>
                                    <td className="p-2">{med.instructions || '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {prescription.additional_advice && (
                          <div className="mt-4 p-3 bg-slate-50 rounded-lg">
                            <p className="text-xs font-semibold text-slate-700">Additional Advice</p>
                            <p className="text-xs text-slate-600 mt-1">
                              {prescription.additional_advice}
                            </p>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 4: WEEKLY AVAILABILITY */}
              {activeTab === 'availability' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="p-5 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="w-5 h-5 text-teal-600" />
                      <h3 className="font-bold text-slate-900 text-sm">Weekly Consultation Schedule</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Enable the days you work and set your consultation timings.
                    </p>
                  </div>

                  <div className="p-5 space-y-3">
                    {DAYS.map((day) => {
                      const item = selectedDayAvailability(day);
                      const enabled = item?.is_available ?? false;

                      return (
                        <div
                          key={day}
                          className={`grid grid-cols-1 md:grid-cols-12 gap-3 items-center p-4 rounded-xl border ${enabled ? 'border-teal-200 bg-teal-50/40' : 'border-slate-200 bg-slate-50'
                            }`}
                        >
                          <div className="md:col-span-3 flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={(e) =>
                                updateAvailability(day, 'is_available', e.target.checked)
                              }
                              className="w-4 h-4 accent-teal-600"
                            />
                            <span className="text-sm font-semibold text-slate-800">{day}</span>
                          </div>

                          <div className="md:col-span-3">
                            <label className="block text-[10px] text-slate-500 mb-1">Start Time</label>
                            <input
                              type="time"
                              disabled={!enabled}
                              value={item?.start_time || '09:00'}
                              onChange={(e) =>
                                updateAvailability(day, 'start_time', e.target.value)
                              }
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white disabled:opacity-50"
                            />
                          </div>

                          <div className="md:col-span-3">
                            <label className="block text-[10px] text-slate-500 mb-1">End Time</label>
                            <input
                              type="time"
                              disabled={!enabled}
                              value={item?.end_time || '17:00'}
                              onChange={(e) =>
                                updateAvailability(day, 'end_time', e.target.value)
                              }
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white disabled:opacity-50"
                            />
                          </div>

                          <div className="md:col-span-3">
                            <label className="block text-[10px] text-slate-500 mb-1">Slot Duration</label>
                            <select
                              disabled={!enabled}
                              value={item?.slot_duration_minutes || 30}
                              onChange={(e) =>
                                updateAvailability(day, 'slot_duration_minutes', Number(e.target.value))
                              }
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white disabled:opacity-50"
                            >
                              <option value={15}>15 minutes</option>
                              <option value={20}>20 minutes</option>
                              <option value={30}>30 minutes</option>
                              <option value={45}>45 minutes</option>
                              <option value={60}>60 minutes</option>
                            </select>
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex justify-end pt-3">
                      <button
                        onClick={handleSaveAvailability}
                        disabled={savingAvailability}
                        className="flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg"
                      >
                        <Save className="w-4 h-4" />
                        {savingAvailability ? 'Saving...' : 'Save Weekly Availability'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* CONSULTATION MODAL */}
      {isConsultModalOpen && selectedAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Consultation Notes – {selectedAppt.patient_name}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Patient UHID: {selectedAppt.patient_uhid} | Token #{selectedAppt.queue_number}
            </p>

            <form onSubmit={handleSubmitConsultation} className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 uppercase">
                  Patient Vital Signs
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {([
                    ['blood_pressure', 'Blood Pressure'],
                    ['pulse_rate', 'Pulse Rate'],
                    ['temperature', 'Body Temperature'],
                    ['spo2', 'SpO2 Oxygen'],
                    ['weight', 'Weight']
                  ] as const).map(([key, label]) => (
                    <div key={key}>
                      <label className="text-[10px] text-slate-500">{label}</label>
                      <input
                        type="text"
                        value={vitals[key]}
                        onChange={(e) =>
                          setVitals((previous) => ({
                            ...previous,
                            [key]: e.target.value
                          }))
                        }
                        className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Clinical Impression & Findings
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Record examination findings and diagnosis..."
                  value={clinicalImpression}
                  onChange={(e) => setClinicalImpression(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Follow-up Recommendation
                </label>
                <input
                  type="text"
                  placeholder="e.g. Review after 10 days"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsConsultModalOpen(false)}
                  className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded-lg"
                >
                  Save Consultation Notes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRESCRIPTION MODAL */}
      {isPrescriptionModalOpen && selectedAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Generate Digital Prescription
                </h3>
                <p className="text-xs text-slate-500">
                  Patient: {selectedAppt.patient_name} ({selectedAppt.patient_uhid})
                </p>
              </div>
              <span className="text-xs font-mono px-2.5 py-1 bg-teal-50 text-teal-800 rounded font-semibold">
                CareHealth e-Rx
              </span>
            </div>

            <form onSubmit={handleSubmitPrescription} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Diagnosis
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter diagnosis"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Prescribed Medications
                  </label>
                  <button
                    type="button"
                    onClick={handleAddMedicationRow}
                    className="text-xs text-teal-600 font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Medicine
                  </button>
                </div>

                <div className="space-y-3">
                  {medications.map((med, index) => (
                    <div
                      key={index}
                      className="p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2"
                    >
                      <input
                        required
                        placeholder="Medicine name"
                        value={med.medicine_name}
                        onChange={(e) => handleMedicationChange(index, 'medicine_name', e.target.value)}
                        className="px-2 py-2 text-xs bg-white border border-slate-200 rounded"
                      />
                      <input
                        required
                        placeholder="Dosage (e.g. 500mg)"
                        value={med.dosage}
                        onChange={(e) => handleMedicationChange(index, 'dosage', e.target.value)}
                        className="px-2 py-2 text-xs bg-white border border-slate-200 rounded"
                      />
                      <input
                        required
                        placeholder="Frequency"
                        value={med.frequency}
                        onChange={(e) => handleMedicationChange(index, 'frequency', e.target.value)}
                        className="px-2 py-2 text-xs bg-white border border-slate-200 rounded"
                      />
                      <div className="flex gap-2">
                        <input
                          required
                          placeholder="Duration"
                          value={med.duration}
                          onChange={(e) => handleMedicationChange(index, 'duration', e.target.value)}
                          className="min-w-0 flex-1 px-2 py-2 text-xs bg-white border border-slate-200 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveMedicationRow(index)}
                          disabled={medications.length === 1}
                          className="p-2 text-slate-400 hover:text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <input
                        placeholder="Instructions"
                        value={med.instructions}
                        onChange={(e) => handleMedicationChange(index, 'instructions', e.target.value)}
                        className="sm:col-span-2 px-2 py-2 text-xs bg-white border border-slate-200 rounded"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Dietary & Lifestyle Advice
                </label>
                <textarea
                  rows={2}
                  placeholder="Enter additional advice..."
                  value={additionalAdvice}
                  onChange={(e) => setAdditionalAdvice(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsPrescriptionModalOpen(false)}
                  className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded-lg"
                >
                  Sign & Issue Prescription
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
