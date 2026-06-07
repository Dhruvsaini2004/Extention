# Dhruv Saini — Personal Reference Sheet

> This file contains all personal, academic, technical, and project details.
> Use this as a reference to answer interview questions, fill forms, or craft responses.

---

## Personal Details

| Field | Value |
|---|---|
| Full Name | Dhruv Saini |
| Email | dhruvsaini0125@gmail.com |
| Phone | +91 9058182471 |
| City | Ghaziabad |
| LinkedIn | https://www.linkedin.com/in/dhruv-saini-27a30a296/ |
| GitHub | https://github.com/Dhruvsaini2004 |

---

## Education

| Field | Value |
|---|---|
| College | ABES Engineering College, Ghaziabad |
| Degree | Bachelor of Technology (B.Tech) |
| Branch | Computer Science and Engineering (CSE) |
| Duration | 2023 – 2027 |
| Current Year | 4th Year |
| CGPA | 7.63 / 10.0 |

---

## Technical Skills

| Category | Skills |
|---|---|
| Languages | C, C++, JavaScript |
| Frontend | React.js, HTML, CSS, Tailwind CSS, GSAP |
| Backend | Node.js, Express.js, REST API Development |
| Databases | MongoDB, MySQL |
| Tools | Git, GitHub |
| Deployment | Vercel, Render |
| AI Tools Used | ChatGPT, Google Gemini, GitHub Copilot |

---

## Projects

---

### 1. SnapTick — AI-Powered Attendance System
**Live Demo**: https://snaptick-frontend.onrender.com/
**Tech Stack**: React.js, Node.js, Express.js, MongoDB, Face Recognition API, Tailwind CSS

**What it does:**
A web application where teachers upload a photo of their classroom. The system uses AI-powered face recognition to automatically identify enrolled students in the image and mark their attendance — all within seconds. No manual roll call needed.

**My Role:** Solo developer — handled everything from frontend UI to backend APIs to AI integration and deployment.

**Key Features:**
- Teacher uploads a classroom image
- System detects and matches faces against enrolled student database
- Attendance is marked automatically
- Role-based access for teachers and admins
- Student enrollment with multiple image upload support

**The Challenging Bug I Fixed:**
The face recognition model was giving poor accuracy, especially for Indian skin tones. The root cause was that each student was enrolled with only a single image, giving the model just one reference point. Any variation in lighting, angle, or expression in the attendance photo would throw off the match.

**Solution:** Added a feature to let teachers upload multiple images per student during enrollment. Instead of using a single face descriptor vector, I computed the average across all uploaded images, giving the model a more stable and representative reference. This significantly improved accuracy.

**Learning:** The model wasn't the problem — the input was. Garbage in, garbage out.

**Motivation:** Manual attendance in college wastes 10–15 minutes every class. I wanted to solve a problem I personally experienced every day.

---

### 2. TransIt — Expense Tracker & Bill Splitter
**Tech Stack**: React.js, Node.js, Express.js, MongoDB, Tailwind CSS

**What it does:**
A personal finance web application built specifically for hostel students. Users can track their daily expenses, categorize spending, and monitor their budget. Includes a group bill-splitting feature for when friends go out or do a party — it automatically calculates and shows how much each person owes.

**Key Features:**
- Daily expense tracking and categorization
- Budget visibility and spending insights
- Bill splitting for group outings with per-person settlement tracking
- Responsive dashboard with clean UI

**Target Audience:** Hostel students managing their own finances for the first time.

---

### 3. Moodify — Mood-Based Song Recommender
**Tech Stack**: React.js, Node.js, Express.js, MongoDB, GSAP, Tailwind CSS (Full MERN Stack)

**What it does:**
A web application that detects a user's current mood (happy, sad, or surprised) and recommends songs tailored to that emotional state. Built on the MERN stack with smooth GSAP animations for an engaging user experience.

**Key Features:**
- Mood selection: Happy, Sad, Surprised
- Personalized song recommendations based on mood
- Smooth UI animations using GSAP
- Fully responsive design with Tailwind CSS
- Song data stored and served from MongoDB backend

---

## Certifications & Achievements

- **AWS Training & Certification** — Introduction to Generative AI: Art of the Possible *(August 2025)*
- **AWS Training & Certification** — Foundations of Prompt Engineering *(September 2025)*
- **Certificate of Appreciation** — Industrial Visit, Network Bulls Pvt. Ltd. *(February 2025)*
- Solved **100+ problems on LeetCode** — focused on DSA and algorithmic problem solving

---

## How I Use AI Tools

I actively use ChatGPT, Google Gemini, and GitHub Copilot in my projects:

- **Learning new concepts**: When working with face recognition in SnapTick, the topic was new to me. I used AI tools to understand how face descriptor vectors work and how to implement the recognition pipeline.
- **Debugging**: Used AI to trace errors that were hard to identify manually — especially integration errors between the frontend and backend.
- **UI/UX Design**: Used AI to generate and refine color palettes and layout ideas to make the frontend look clean and consistent.
- **Model Tuning**: Got guidance on improving face recognition accuracy through AI assistance.

I use AI to move faster and learn quicker — not to replace my own thinking. All core architectural decisions, problem-solving approaches, and design choices are mine.

---

## Currently Building

**SmartFill** — A Chrome browser extension that auto-fills recruitment and placement forms using a saved personal profile. When it encounters unknown or open-ended fields, it asks for a rough answer, polishes it using Claude AI, fills the form, and saves the answer to memory for next time. Built to solve the pain of filling repetitive placement forms during final year.

---

## Possible Interview Q&A

---

**Tell me about yourself.**
> I am a final-year Computer Science student at ABES Engineering College, Ghaziabad, with a CGPA of 7.63. I am passionate about full-stack development and building practical, AI-powered applications. I have built three full-stack projects — SnapTick, an AI attendance system; TransIt, an expense tracker for students; and Moodify, a mood-based song recommender. I actively use modern web technologies like React.js, Node.js, and MongoDB, and I am comfortable working across the entire development stack from database design to deployment.

---

**What is your strongest project?**
> SnapTick is my strongest project. It solves a real problem I personally faced — the time wasted on manual attendance in college. I built it entirely solo, from the face recognition integration to the backend APIs and deployment. The most satisfying part was diagnosing and fixing an accuracy issue with Indian skin tones by implementing a face descriptor averaging approach. It taught me how to think beyond code and solve real-world constraints.

---

**Describe a bug that took you a long time to fix.**
> In SnapTick, my face recognition model had poor accuracy, especially for Indian skin tones. After debugging, I realized I was enrolling each student with a single image, giving the model just one reference vector. Any change in lighting or angle during attendance would break the match. My fix was allowing teachers to upload multiple images per student and averaging the face descriptor vectors — giving the model a stable reference. The accuracy improved noticeably. The key learning was: the model wasn't the problem, the input was.

---

**Describe a project you built from nothing.**
> SnapTick started from a frustration I personally observed every day in college — teachers spending 10–15 minutes just calling out names for attendance. I decided to build something to fix it. I built the entire system solo — React.js frontend, Node.js and Express.js backend, MongoDB database, face recognition integration, and deployment on Render. The most rewarding part was seeing a real classroom problem become a working, deployed product.

---

**Have you used AI tools in your work?**
> Yes, actively. While building SnapTick, face recognition was new territory for me, so I used ChatGPT, Gemini, and GitHub Copilot to understand how face descriptor vectors work, debug tricky integration errors, and fine-tune the model's accuracy. I also used AI to generate and refine color palettes for a cleaner UI. That said, all core decisions — the architecture, the accuracy fix, the API design — were mine. AI helped me move faster and learn quicker, not replace the thinking.

---

**Why should we hire you?**
> I build things that solve real problems. Every project I have built — from SnapTick to TransIt — came from a genuine need I or people around me faced. I am comfortable across the full stack, I learn new technologies quickly (as I did with face recognition APIs), and I am not afraid to debug deep problems until I find the real root cause. I also use AI tools effectively to boost my productivity without losing ownership of my work.

---

**Where do you see yourself in 5 years?**
> I see myself as a strong full-stack engineer working on impactful products, ideally in a role where I can keep building at the intersection of AI and web development. I want to grow from someone who builds features to someone who designs systems and leads technical decisions.

---

**What are your strengths?**
> Problem solving, building end-to-end projects independently, learning new tools quickly, and writing clean structured code. I am also good at identifying the real root cause of a problem rather than just patching the symptom — the SnapTick bug is a good example of that.

---

**What are your weaknesses?**
> I sometimes spend too much time trying to find the perfect solution before starting to build. I have been working on this by setting time-boxed exploration periods — if I have not found the answer in a fixed time, I start with the best option I have and iterate.

---

## Quick Facts (for forms)

| Field | Value |
|---|---|
| Full Name | Dhruv Saini |
| Email | dhruvsaini0125@gmail.com |
| Phone | +91 9058182471 |
| College | ABES Engineering College |
| Degree | B.Tech CSE |
| CGPA | 7.63 |
| Graduation Year | 2027 |
| Current Year | 4th Year |
| Primary Skills | React.js, Node.js, MongoDB, JavaScript |
| Preferred Role | Full-Stack Developer / SDE |
| Available For | Internship / Full-Time (2027) |
| GitHub | github.com/Dhruvsaini2004 |
| LinkedIn | linkedin.com/in/dhruv-saini-27a30a296 |
