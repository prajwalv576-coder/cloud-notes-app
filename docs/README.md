# ☁️ Cloud Notes AI

> A full-stack serverless notes application built on AWS — with AI-powered smart tagging, voice input, and offline draft support.

![Architecture](docs/architecture-description.md)

---

## ✨ Features

| Feature | Description |
|---|---|
| 📝 Full CRUD | Create, read, update, delete notes |
| 🔍 Smart Search | Real-time search across title and content |
| 📌 Pin Notes | Pin important notes to the top |
| 🎙 Voice Input | Speak your notes using SpeechRecognition API |
| 🤖 Smart Priority | Auto-detects keywords like "urgent", "exam", "interview" |
| 💾 Offline Drafts | Auto-saves drafts to localStorage |
| 🌙 Dark/Light Mode | Toggle with persistent preference |
| 📊 Dashboard Stats | Overview cards with live counts |
| 📱 Mobile Friendly | Responsive sidebar + glass UI |

---

## 🏗️ AWS Architecture

```
Browser (S3 Static Website)
        │
        ▼
   API Gateway (REST)
        │
        ▼
  Lambda Function (Node.js 18)
        │
        ▼
    DynamoDB Table
```

**All services are within the AWS Free Tier:**
- S3: 5 GB storage, 20K GET requests/month free
- API Gateway: 1M API calls/month free (first 12 months)
- Lambda: 1M requests/month + 400K GB-seconds compute free forever
- DynamoDB: 25 GB storage + 25 RCU/WCU free forever

---

## 📁 Project Structure

```
cloud-notes-app/
├── frontend/
│   ├── index.html          # Main HTML page
│   ├── css/
│   │   └── style.css       # All styles (glassmorphism + dark/light)
│   └── js/
│       ├── config.js       # API URL + app settings
│       ├── api.js          # AWS API Gateway calls
│       ├── notes.js        # State, filtering, smart tagging
│       ├── ui.js           # DOM rendering & toast notifications
│       ├── voice.js        # SpeechRecognition integration
│       └── app.js          # Main controller, event wiring
│
├── backend/
│   └── lambda/
│       ├── index.js        # Lambda handler (all routes)
│       └── package.json    # npm dependencies
│
└── docs/
    ├── README.md           # This file
    └── architecture.md     # Architecture diagram
```

---

## 🚀 Deployment Guide

### Step 1 — Create DynamoDB Table

1. Open [AWS DynamoDB Console](https://console.aws.amazon.com/dynamodb/)
2. Click **Create table**
3. Configure:
   - **Table name:** `CloudNotesTable`
   - **Partition key:** `noteId` (String)
   - **Billing mode:** On-demand (pay per request — free tier friendly)
4. Click **Create table**

**Schema used by the app:**

| Field | Type | Description |
|---|---|---|
| `noteId` | String (PK) | UUID, auto-generated |
| `title` | String | Note title (max 100 chars) |
| `content` | String | Note body (max 5000 chars) |
| `category` | String | personal / work / study / ideas / other |
| `priority` | String | low / medium / high |
| `pinned` | Boolean | Pinned to top |
| `createdAt` | String | ISO 8601 timestamp |
| `updatedAt` | String | ISO 8601 timestamp |

---

### Step 2 — Deploy the Lambda Function

#### 2a. Package the code

```bash
cd backend/lambda
npm install
zip -r lambda-deployment.zip index.js node_modules package.json
```

#### 2b. Create Lambda function

1. Open [AWS Lambda Console](https://console.aws.amazon.com/lambda/)
2. Click **Create function** → **Author from scratch**
3. Configure:
   - **Function name:** `CloudNotesHandler`
   - **Runtime:** Node.js 18.x
   - **Architecture:** x86_64
4. Click **Create function**

#### 2c. Upload the code

1. In the Lambda function page, scroll to **Code source**
2. Click **Upload from** → **.zip file**
3. Upload `lambda-deployment.zip`

#### 2d. Set environment variables

In **Configuration** → **Environment variables**, add:

| Key | Value |
|---|---|
| `TABLE_NAME` | `CloudNotesTable` |
| `AWS_REGION` | `us-east-1` (or your region) |

#### 2e. Grant DynamoDB permissions

1. Go to **Configuration** → **Permissions**
2. Click the IAM Role link
3. Click **Add permissions** → **Attach policies**
4. Search and attach: **AmazonDynamoDBFullAccess**
   *(For production, create a least-privilege policy with only PutItem, GetItem, UpdateItem, DeleteItem, Scan on your specific table)*

---

### Step 3 — Set Up API Gateway

1. Open [AWS API Gateway Console](https://console.aws.amazon.com/apigateway/)
2. Click **Create API** → **REST API** → **Build**
3. Configure:
   - **API name:** `CloudNotesAPI`
   - **Endpoint type:** Regional
4. Click **Create API**

#### Create Resources and Methods

**Resource: `/notes`**

```
Action → Create Resource
Resource Name: notes
Resource Path: /notes
☑ Enable API Gateway CORS
```

Add methods to `/notes`:
- `GET` → Lambda proxy → `CloudNotesHandler`
- `POST` → Lambda proxy → `CloudNotesHandler`
- `OPTIONS` → Mock (for CORS)

**Resource: `/notes/{id}`**

```
Select /notes → Create Resource
Resource Name: {id}
Resource Path: {id}
☑ Enable API Gateway CORS
```

Add methods to `/notes/{id}`:
- `PUT` → Lambda proxy → `CloudNotesHandler`
- `DELETE` → Lambda proxy → `CloudNotesHandler`
- `OPTIONS` → Mock (for CORS)

#### Enable CORS

For each resource, select it and click **Actions → Enable CORS**:
- Access-Control-Allow-Origin: `'*'`
- Click **Enable CORS and replace existing CORS headers**

#### Deploy the API

1. Click **Actions** → **Deploy API**
2. **Deployment stage:** `[New Stage]`
3. **Stage name:** `prod`
4. Click **Deploy**
5. Copy the **Invoke URL** — you'll need it in the next step

Example: `https://abc123def.execute-api.us-east-1.amazonaws.com/prod`

---

### Step 4 — Configure Frontend

Open `frontend/js/config.js` and update:

```javascript
API_BASE_URL: "https://YOUR_API_GATEWAY_ID.execute-api.us-east-1.amazonaws.com/prod",
DEMO_MODE: false,  // ← Set to false to use real AWS backend
```

---

### Step 5 — Host Frontend on S3

#### 5a. Create an S3 bucket

1. Open [AWS S3 Console](https://s3.console.aws.amazon.com/)
2. Click **Create bucket**
3. Configure:
   - **Bucket name:** `cloud-notes-app-yourname` (must be globally unique)
   - **Region:** Same as Lambda
   - **Block Public Access:** Uncheck all (we need public read for a website)
4. Click **Create bucket**

#### 5b. Enable static website hosting

1. Go to bucket → **Properties** tab
2. Scroll to **Static website hosting** → **Edit**
3. Enable, set:
   - **Index document:** `index.html`
   - **Error document:** `index.html`
4. Save

#### 5c. Set bucket policy for public read

Go to **Permissions** → **Bucket policy** and paste:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadGetObject",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME/*"
    }
  ]
}
```

Replace `YOUR-BUCKET-NAME` with your actual bucket name.

#### 5d. Upload frontend files

**Option A — AWS Console:**
1. Go to bucket → **Objects** tab → **Upload**
2. Upload `frontend/index.html`
3. Upload `frontend/css/` folder
4. Upload `frontend/js/` folder

**Option B — AWS CLI:**
```bash
aws s3 sync frontend/ s3://YOUR-BUCKET-NAME/ --delete
```

#### 5e. Access your app

Your app URL will be:
```
http://YOUR-BUCKET-NAME.s3-website-us-east-1.amazonaws.com
```

Find the exact URL under S3 → Properties → Static website hosting.

---

## 🧪 Testing the API

Test your API Gateway endpoints with curl:

```bash
# Base URL
BASE="https://YOUR_API_ID.execute-api.us-east-1.amazonaws.com/prod"

# Create a note
curl -X POST "$BASE/notes" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test Note","content":"Hello from curl!","category":"personal","priority":"low"}'

# Get all notes
curl "$BASE/notes"

# Update a note (replace NOTE_ID)
curl -X PUT "$BASE/notes/NOTE_ID" \
  -H "Content-Type: application/json" \
  -d '{"title":"Updated Title","priority":"high"}'

# Delete a note
curl -X DELETE "$BASE/notes/NOTE_ID"
```

---

## 🔧 Local Development (Demo Mode)

The app works fully offline in **Demo Mode** — no AWS account needed!

1. Set `DEMO_MODE: true` in `config.js` (already the default)
2. Open `frontend/index.html` in your browser
3. All notes are stored in your browser's localStorage

To run with a local server:
```bash
cd frontend
npx serve .
# or
python3 -m http.server 8080
```

---

## 🔒 Security Recommendations (Production)

- Add **Amazon Cognito** for user authentication
- Restrict CORS `Allow-Origin` to your S3 URL
- Use a **least-privilege IAM policy** for Lambda
- Enable **CloudFront** in front of S3 for HTTPS + CDN
- Add **API Gateway usage plans** and API keys
- Enable **DynamoDB point-in-time recovery**

---

## 💼 Resume Description

> **Cloud Notes AI** — Full-stack serverless web application built on AWS (S3, Lambda, API Gateway, DynamoDB). Implemented a REST API with Node.js Lambda functions handling CRUD operations with input validation and error handling. Frontend features real-time voice input via the Web Speech API, auto-priority detection using keyword analysis, offline draft persistence with localStorage, and a responsive glassmorphism UI with dark/light mode. Deployed on S3 static hosting within AWS Free Tier limits.

---

## 📄 License

MIT — free to use and modify.
