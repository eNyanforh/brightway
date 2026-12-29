import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import DegreePage from '../pages/DegreePage';
import { campusApi } from '../api/campus';

vi.mock('../api/campus', () => ({campusApi:{degree:vi.fn()}}));
vi.mock('../auth/useAuth', () => ({useAuth:()=>({account:{id:'person'}})}));
afterEach(()=>{cleanup();vi.resetAllMocks();});

const offering={id:'section',course:{code:'ENG101',name:'Writing',objectives:'Draft an essay'},
  term:{name:'Fall'},teacher:{username:'lecturer'},room:'B',weekday:2,startMinute:600,endMinute:660,section:'A'};
const dashboard={institution:'Alpha',pagination:{},contact:{verifiedAt:'2026-01-01'},calendar:[],
  settings:{timezone:'Africa/Monrovia'},duties:[],sittings:[],exceptions:[],agenda:[],offerings:[]};
const classroom={offering,modules:[],meetings:[],attendance:[],reports:[],posts:[],instructor:false};
function open(path='/campus/alpha/degree'){
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/campus/:id/degree/:room?" element={<DegreePage/>}/>
  </Routes></MemoryRouter>);
}
it('keeps registration available to a new student without classes',async()=>{
  campusApi.degree.mockResolvedValue({...dashboard,me:{number:'A1',curriculum:{level:1,program:{name:'English'}}},
    history:[],credits:[],available:[]});
  open();
  await screen.findByRole('heading',{name:'Course registration'});
  expect(screen.getByText(/No classes scheduled/)).toBeTruthy();
  expect(screen.queryByText('Academic administration')).toBeNull();
});
it('opens the learner classroom from a moved agenda entry and returns to the same institution',async()=>{
  campusApi.degree.mockResolvedValueOnce({...dashboard,offerings:[{...offering,enrolled:true}],
    agenda:[{offeringId:'section',date:'2026-12-29',minute:660,room:'New Hall',moved:true}]})
    .mockResolvedValueOnce(classroom);
  open();
  const link=await screen.findByRole('link',{name:/ENG101/});
  expect(link.closest('article').textContent).toContain('New Hall · Rescheduled');
  fireEvent.click(link);
  await screen.findByText('Draft an essay');
  expect(campusApi.degree.mock.calls[1].slice(0,2)).toEqual(['alpha','section']);
  expect(screen.getByRole('link',{name:'My timetable'}).getAttribute('href')).toBe('/campus/alpha/degree');
  expect(screen.queryByText('Teaching tools')).toBeNull();
});
it('assigned lecturer gets a classroom link without student registration controls',async()=>{
  campusApi.degree.mockResolvedValue({...dashboard,teacher:true,offerings:[{...offering,assigned:true,students:4,capacity:20}]});
  open();
  const link=await screen.findByRole('link',{name:'Open classroom'});
  expect(link.getAttribute('href')).toBe('/campus/alpha/degree/section');
  expect(screen.queryByText('Course registration')).toBeNull();
});
it('hides cancelled meeting links even when a stale URL is present',async()=>{
  campusApi.degree.mockResolvedValue({...classroom,meetings:[{id:'m',cancelled:true,
    startsAt:'2026-12-29T10:00Z',endsAt:'2026-12-29T11:00Z',url:'https://example.invalid/meeting'}]});
  open('/campus/alpha/degree/section');
  await screen.findByText('Cancelled');
  expect(screen.queryByRole('link',{name:'Join class'})).toBeNull();
});
it('clears classroom content during revalidation and after access is withdrawn',async()=>{
  let reject;
  campusApi.degree.mockResolvedValueOnce(classroom).mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail;}));
  open('/campus/alpha/degree/section');
  await screen.findByText('Draft an essay');
  fireEvent.focus(window);
  expect(screen.queryByText('Draft an essay')).toBeNull();
  await act(async()=>reject(Object.assign(new Error('Access withdrawn'),{status:403})));
  expect(screen.getByRole('alert').textContent).toContain('Access withdrawn');
  expect(screen.queryByText('Draft an essay')).toBeNull();
});
it('recovers from an interrupted dashboard request on explicit retry',async()=>{
  campusApi.degree.mockRejectedValueOnce(new Error('Disconnected')).mockResolvedValueOnce(dashboard);
  open();
  fireEvent.click(await screen.findByRole('button',{name:'Reload'}));
  await screen.findByRole('heading',{name:'Weekly timetable'});
  expect(screen.queryByRole('alert')).toBeNull();
});
it('distinguishes the current official result from previous course grades',async()=>{
  const current={revision:2,grade:'A',gradePoints:'4',earned:85,maximum:100,createdAt:'2030-01-10'};
  campusApi.degree.mockResolvedValue({...dashboard,me:{number:'A1',curriculum:{level:1,program:{name:'English'}}},
    termTotals:[{id:"fall",year:"2029",name:"Fall",courses:1,listedCredits:3,earned:85,maximum:100}],
    history:[],credits:[],available:[],transcript:[{id:'enrollment',
      offering:{course:{...offering.course,credits:3},term:{name:'Fall',year:{name:'2029'}}},
      results:[current,{...current,revision:1,grade:'B',gradePoints:'3',earned:80}]}]});
  open();
  await screen.findByText(/Official grade A · 85\/100/);
  expect(screen.getByText(/1 course result · 3 listed credits · 85\/100 assessment points/)).toBeTruthy();
  fireEvent.click(screen.getByText('Previous results'));
  expect(screen.getByText(/Revision 1 · B · 80\/100/)).toBeTruthy();
  expect(screen.queryByText(/Official grade B/)).toBeNull();
});

it('shows graduation before archival in registrar status history',async()=>{
  campusApi.degree.mockResolvedValue({...dashboard, registrar:true, admission:[], source:[], requirements:[], requests:[],
    faculty:[],department:[],program:[],curriculum:[],year:[],term:[],course:[],student:[],
    progression:[{id:'archive',number:'BW-12',previous:'GRADUATED',status:'ARCHIVED',createdAt:'2030-02-01'}]});
  open();
  fireEvent.click(await screen.findByText('Student status history'));
  expect(screen.getByText(/BW-12 · GRADUATED → ARCHIVED/)).toBeTruthy();
});

it('keeps the catalog available without registration or learner controls for an academic manager', async () => {
  campusApi.degree.mockResolvedValue({...dashboard, manager:true, registrar:false, source:[], requirements:[],
    faculty:[], department:[], program:[], curriculum:[], year:[], term:[], course:[], activity:[]});
  open();
  expect(await screen.findByText('Create faculty', { selector: 'summary' })).toBeTruthy();
  for (const label of ['Registration requests', 'Register for academic period', 'Record verified prior credit']) {
    expect(screen.queryByText(label)).toBeNull();
  }
});
