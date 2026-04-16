const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('./'));

const API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`;

function loadKnowledgeBase() {
    const dirPath = path.join(__dirname, 'knowledge_docs');
    let combinedContent = "";
    try {
        if (fs.existsSync(dirPath)) {
            const files = fs.readdirSync(dirPath);
            files.forEach(file => {
                const filePath = path.join(dirPath, file);
                const content = fs.readFileSync(filePath, 'utf8');
                combinedContent += `\n--- SOURCE DOCUMENT: ${file} ---\n${content}\n`;
            });
        } else {
            console.warn("Folder 'knowledge_docs' not found.");
        }
    } catch (err) {
        console.error("Error loading knowledge docs:", err);
    }
    return combinedContent;
}

app.post('/summarize', async (req, res) => {
    try {
        const articleText = req.body.text || "";
        const mode = req.body.mode || "summary";

        if (!articleText) {
            return res.status(400).json({ error: "No text provided for analysis." });
        }

        let prompt = "";

        if (mode === 'analysis') {
            const knowledgeContext = loadKnowledgeBase();
            prompt = `
            You are an expert Sustainability Analyst. 
            
            REFERENCE KNOWLEDGE DOCUMENTS (RAG Context):
            ${knowledgeContext}

            USER TEXT TO ANALYZE:
            "${articleText}"

            MODE: Deep Analysis of Sustainability & Global Citizenship
            
            INSTRUCTIONS:
            1. Use the provided REFERENCE KNOWLEDGE DOCUMENTS to verify claims, provide context, or compare the USER TEXT against current industry standards.
            2. Explicitly mention how the USER TEXT aligns with or differs from the initiatives described in the knowledge documents.
            3. Return your response ONLY as a JSON object with one key: "content".
            4. Use \\n for line breaks within the content string.
            `;
        } else {
            prompt = `
            You are an expert Sustainability Analyst.
            
            USER TEXT TO SUMMARIZE:
            "${articleText}"

            MODE: Concise Summary of Key Initiatives
            
            INSTRUCTIONS:
            1. Provide a concise summary strictly based on the USER TEXT provided above.
            2. Do not use outside knowledge or other reference documents.
            3. Return your response ONLY as a JSON object with one key: "content".
            4. Use \\n for line breaks within the content string.
            `;
        }

        const response = await fetch(GEMINI_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
            }),
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error("Gemini API Error:", errorData);
            throw new Error(`API call failed with status: ${response.status}`);
        }

        const data = await response.json();
        
        if (!data.candidates || data.candidates.length === 0) {
            throw new Error("No response from AI model.");
        }

        const aiResponseText = data.candidates[0].content.parts[0].text;
        
        const match = aiResponseText.match(/{[\s\S]*}/);
        if (!match) {
            throw new Error("No valid JSON found in the AI response.");
        }

        const aiJson = JSON.parse(match[0]);
        res.json(aiJson);

    } catch (error) {
        console.error('Final Error Catch:', error.message);
        res.status(500).json({ content: 'Error processing request: ' + error.message });
    }
});

app.listen(PORT, () => {
  console.log(`Sustainability Summarizer with RAG listening on http://localhost:${PORT}`);
});