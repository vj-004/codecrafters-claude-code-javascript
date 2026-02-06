import OpenAI from "openai";
import { readFile, writeFile } from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';

async function Read(filePath){

  const content = await readFile(filePath, 'utf8');
  return content;

}

async function Write(filePath, content) {
  await writeFile(filePath, content, 'utf8');
}

const execAsync = promisify(exec);

async function Bash(cmd) {
  console.log('command: ', cmd);

  const { stdout, stderr } = await execAsync(cmd);
  console.log("result: ", {stdout, stderr});
  if(stderr === "") return stdout;
  return stderr;
}



async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  const messages = [{ role: "user", content: prompt }];

  while(true){

      const response = await client.chat.completions.create({
        model: "anthropic/claude-haiku-4.5",
        messages: messages,
        tools: [
          {
            "type": "function",
            "function": {
              "name": "Read",
              "description": "Read and return the contents of a file",
              "parameters": {
                "type": "object",
                "properties": {
                  "file_path": {
                    "type": "string",
                    "description": "The path to the file to read"
                  }
                },
                "required": ["file_path"]
              }
            }
          },
          {
            "type": "function",
            "function": {
              "name": "Write",
              "description": "Write content to a file",
              "parameters": {
                "type": "object",
                "required": ["file_path", "content"],
                "properties": {
                  "file_path": {
                    "type": "string",
                    "description": "The path of the file to write to"
                  },
                  "content": {
                    "type": "string",
                    "description": "The content to write to the file"
                  }
                }
              }
            }
          },
          {
            "type": "function",
            "function": {
              "name": "Bash",
              "description": "Execute a shell command",
              "parameters": {
                "type": "object",
                "required": ["command"],
                "properties": {
                  "command": {
                    "type": "string",
                    "description": "The command to execute"
                  }
                }
              }
            }
          }
        ]
      });

      if (!response.choices || response.choices.length === 0) {
        throw new Error("no choices in response");
      }

      const message = response.choices[0].message;
      messages.push(message);
      if(!message.tool_calls || message.tool_calls.length === 0){
        console.log(message.content);
        break;
      }

      if(message.tool_calls){
        const tool = message.tool_calls[0];
        const fnName = tool.function.name;
        const fnArgs = JSON.parse(tool.function.arguments);
        if(fnName === "Read"){
          const data = await Read(fnArgs.file_path);
          messages.push({
            role: "tool",
            tool_call_id: tool.id,
            content: data
          });
        }
        else if(fnName === "Write"){
          Write(fnArgs.file_path, fnArgs.content);
          messages.push({
            role: "tool",
            tool_call_id: tool.id,
            content: fnArgs.content
          });
        }
        else if(fnName === "Bash"){
          const result = await Bash(fnArgs.command);
          messages.push({
            role: "tool",
            tool_call_id: tool.id,
            content: result
          });
        }
      }

  }

  
}

main();
