export type Row = Record<string, unknown>;
export interface Field {
  key: string; label: string; kind?: 'number' | 'email' | 'date' | 'time' | 'datetime-local' | 'textarea' | 'lines' | 'choices';
  required?: boolean; options?: readonly string[]; source?: string; createOnly?: boolean; updateOnly?: boolean;
}
export interface Resource {
  label: string; path: string; permission: string; columns: string[]; fields: Field[];
  columnLabels?: Record<string,string>;
  updatePath?: string; deletePath?: string; createPath?: string; parent?: { label: string; source: string };
  updateMethod?: 'put' | 'patch';
  createPermission?: string; updatePermission?: string; deletePermission?: string;
  /** Backend supports ?search= (min 2 chars) for this list. */ searchable?: boolean;
  /** Dedicated detail page, :id is the row id. */ detailPath?: string;
  noCreate?: boolean; noUpdate?: boolean; noDelete?: boolean; deleteStatus?: string;
  filters?: { key: string; label: string; source?: string; options?: readonly string[] }[];
}
const f = (key: string, label: string, extra: Partial<Field> = {}): Field => ({key,label,...extra});
const name = f('name','Name',{required:true});
const code = f('code','Code',{required:true,createOnly:true});
const desc = f('description','Description',{kind:'textarea'});
const status = (options: string[]) => f('status','Status',{options,updateOnly:true});
const institution = f('institutionId','Institution',{source:'/institutions',required:true,createOnly:true});
const course = f('courseId','Course',{source:'/courses',required:true,createOnly:true});
const batch = f('batchId','Batch',{source:'/batches',required:true,createOnly:true});
export const resources: Record<string, Resource> = {
  institutions: { label:'Institutions',path:'/institutions',permission:'institution',columns:['code','name','type','organizationName','districtName','status'],
    filters:[{key:'organizationId',label:'Organization',source:'/organizations'},{key:'institutionType',label:'Category',source:'/institution-categories'},{key:'districtId',label:'District',source:'/districts'}],
    fields:[code,name,f('type','Category',{required:true,source:'/institution-categories'}),f('organizationId','Organization (leave blank for independent)',{source:'/organizations'}),f('districtId','District',{source:'/districts'}),f('state','State',{required:true}),f('city','City'),f('contactEmail','Contact email',{kind:'email'}),f('contactPhone','Contact phone'),status(['ACTIVE','INACTIVE','ARCHIVED'])] },
  organizations: {label:'Organizations',path:'/organizations',permission:'organization',columns:['code','name','type','institutionCount','status'],noDelete:true,
    fields:[code,name,f('type','Organization type',{required:true,options:['GOVERNMENT','PRIVATE','PLATFORM'],createOnly:true}),desc,status(['ACTIVE','INACTIVE','ARCHIVED'])]},
  districts: {label:'Districts',path:'/districts',permission:'district',columns:['code','name','state','status'],noDelete:true,fields:[code,name,f('state','State'),status(['ACTIVE','INACTIVE','ARCHIVED'])]},
  users: {label:'Accounts',path:'/users',permission:'user',columns:['registrationNumber','firstName','lastName','email','role','status'],noCreate:true,
    fields:[f('firstName','First name',{required:true}),f('lastName','Last name'),f('phone','Phone'),f('address','Address')],filters:[{key:'institutionId',label:'Institution',source:'/institutions'},{key:'role',label:'Role',options:['SUPER_ADMIN','TN_GOVT_ADMIN','INSTITUTION_ADMIN','TRAINER','TRAINEE']}]},
  trainers: {label:'Trainers',path:'/trainers',permission:'trainer',columns:['registrationNumber','firstName','lastName','email','status'],noCreate:true,updatePath:'/trainers/:id/profile',deletePath:'/users/:id',deletePermission:'user:delete',
    fields:[f('qualification','Qualification'),f('expertise','Expertise (one per line)',{kind:'lines'}),f('certifications','Certifications (one per line)',{kind:'lines'}),f('yearsExperience','Years of experience',{kind:'number'}),f('bio','Bio',{kind:'textarea'})]},
  courses: {label:'Courses',path:'/courses',permission:'course',columns:['code','name','deliveryMode','durationHours','status'],fields:[code,name,desc,f('categoryId','Category',{source:'/course-categories'}),f('durationHours','Duration in hours',{kind:'number'}),f('deliveryMode','Delivery mode',{options:['ONLINE','OFFLINE','HYBRID']}),f('learningObjectives','Learning objectives (one per line)',{kind:'lines'}),f('minAttendancePct','Minimum attendance %',{kind:'number'}),f('minScorePct','Minimum score %',{kind:'number'}),status(['DRAFT','ACTIVE','ARCHIVED'])]},
  categories: {label:'Course categories',path:'/course-categories',permission:'course',columns:['name','description'],noUpdate:true,noDelete:true,fields:[name,desc]},
  modules: {label:'Course modules',path:'/courses/:parent/modules',permission:'module',columns:['title','sequence','durationHours'],parent:{label:'Course',source:'/courses'},updatePath:'/modules/:id',deletePath:'/modules/:id',fields:[f('title','Title',{required:true}),desc,f('sequence','Sequence',{required:true,kind:'number'}),f('durationHours','Duration in hours',{kind:'number'})]},
  batches: {label:'Batches',path:'/batches',permission:'batch',columns:['code','name','courseName','institutionName','startDate','endDate','status'],filters:[{key:'institutionId',label:'Institution',source:'/institutions'}],fields:[code,name,course,institution,f('startDate','Start date',{required:true,kind:'date'}),f('endDate','End date',{required:true,kind:'date'}),f('capacity','Capacity',{kind:'number'}),f('scheduleNotes','Schedule notes',{kind:'textarea'}),f('dailyStart','Daily start',{kind:'time'}),f('dailyEnd','Daily end',{kind:'time'}),status(['PLANNED','ACTIVE','COMPLETED','CANCELLED'])]},
  enrollments: {label:'Enrollments',path:'/enrollments',permission:'enrollment',columns:['traineeName','batchName','courseName','status','progressPct'],deleteStatus:'DROPPED',deletePermission:'enrollment:update',fields:[batch,f('traineeId','Trainee',{required:true,source:'/trainees',createOnly:true}),status(['PENDING','ACTIVE','COMPLETED','DROPPED','REJECTED']),f('progressPct','Progress %',{kind:'number',updateOnly:true})]},
  materials: {label:'Learning materials',path:'/materials',permission:'material',columns:['title','type','courseName','batchName','status'],fields:[f('title','Title',{required:true}),desc,f('type','Type',{options:['LINK','DOCUMENT','VIDEO','PRESENTATION','OTHER']}),{...course,required:false},{...batch,required:false},f('externalUrl','Content URL',{required:true}),status(['ACTIVE','INACTIVE','ARCHIVED'])]},
  sessions: {label:'Class sessions',path:'/attendance/sessions',permission:'attendance',columns:['topic','batchName','sessionDate','startTime','endTime','status'],noDelete:true,fields:[batch,f('sessionDate','Date',{required:true,kind:'date',createOnly:true}),f('startTime','Start time',{required:true,kind:'time',createOnly:true}),f('endTime','End time',{kind:'time'}),f('topic','Topic'),status(['OPEN','CLOSED'])]},
  attendance: {label:'Attendance records',path:'/attendance/records',permission:'attendance',columns:['traineeName','batchName','sessionDate','status','remarks'],noCreate:true,noDelete:true,updateMethod:'patch',updatePermission:'attendance:correct',fields:[f('status','Attendance',{required:true,options:['PRESENT','ABSENT','LATE','EXCUSED']}),f('reason','Reason for correction',{required:true})]},
  assessments: {label:'Assessments',path:'/assessments',permission:'assessment',columns:['title','type','courseName','batchName','totalMarks','status'],noDelete:true,fields:[f('title','Title',{required:true}),desc,course,{...batch,required:false},f('type','Type',{createOnly:true,options:['QUIZ','EXAM','ASSIGNMENT','PRACTICAL']}),f('passingMarks','Passing marks',{kind:'number'}),f('maxAttempts','Maximum attempts',{kind:'number'}),f('durationMinutes','Duration in minutes',{kind:'number'}),f('scheduledStart','Available from',{kind:'datetime-local'}),f('scheduledEnd','Deadline',{kind:'datetime-local'}),status(['DRAFT','PUBLISHED','CLOSED'])]},
  questions: {label:'Assessment questions',path:'/assessments/:parent/questions',permission:'assessment',parent:{label:'Assessment',source:'/assessments'},columns:['sequence','questionText','type','marks'],createPermission:'assessment:update',deletePath:'/assessment-questions/:id',deletePermission:'assessment:update',fields:[f('questionText','Question',{required:true,kind:'textarea'}),f('type','Type',{options:['MCQ','MULTI_SELECT','TRUE_FALSE','SHORT_ANSWER','ESSAY']}),f('marks','Marks',{kind:'number',required:true}),f('sequence','Sequence',{kind:'number',required:true}),f('options','Options (one per line; prefix correct choices with *)',{kind:'choices'}),f('expectedAnswer','Expected answer'),f('explanation','Explanation',{kind:'textarea'})]},
  submissions: {label:'Assessment submissions',path:'/assessment-submissions',permission:'assessment',columns:['traineeName','assessmentTitle','status','obtainedMarks','percentage'],noCreate:true,noUpdate:true,noDelete:true,fields:[]},
  certificates: {label:'Certificates',path:'/certificates',permission:'certificate',columns:['certificateNumber','traineeName','courseName','status','issuedAt'],noCreate:true,noUpdate:true,noDelete:true,fields:[]},
  requests: {label:'Certificate approvals',path:'/certificates/requests',permission:'certificate',columns:['traineeName','courseName','status','attendancePct','scorePct'],noCreate:true,noUpdate:true,noDelete:true,fields:[]},
  remarks: {label:'Verification remarks',path:'/remarks',permission:'remark',columns:['resourceType','institutionName','remark','status','createdByName'],noUpdate:true,noDelete:true,fields:[f('resourceType','Record type',{required:true,options:['trainee','enrollment','attendance_record','assessment_result','certificate','batch']}),f('resourceId','Record ID (from record details)',{required:true}),f('remark','Remark',{required:true,kind:'textarea'}),f('status','Verification status',{options:['NOTED','VERIFIED','FLAGGED']})]},
};
export const labelFor = (key: string) => key.replace(/([A-Z])/g,' $1').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());

resources.trainees={label:'Assigned trainees',path:'/trainees',permission:'trainee',columns:['registrationNumber','firstName','lastName','email','institutionName','overallProgressPct','attendancePct','status'],noCreate:true,noUpdate:true,noDelete:true,fields:[],filters:[{key:'batchId',label:'Batch',source:'/batches'}]};
resources.batches.filters=[{key:'courseId',label:'Course',source:'/courses'}];

resources.courses.searchable=true; resources.courses.detailPath='/trainer/courses/:id';
resources.batches.searchable=true; resources.batches.detailPath='/trainer/batches/:id';
resources.trainees.searchable=true;
resources.enrollments.searchable=true;
