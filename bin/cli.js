#!/usr/bin/env node
console.log("Getting Available Transcript Windows...\n\n");

import * as inquirer from '@inquirer/prompts';
import child_process from 'child_process';
import util from 'util';
import { existsSync } from 'node:fs';
import cliProgress from 'cli-progress';
import WebSocket from 'ws';

const exec = util.promisify(child_process.exec);

const delay = (delay)=>new Promise((resolve, reject)=>setTimeout(resolve, delay));

async function getTargets() {
    return await fetch('http://localhost:9222/json/list')
    .then(
        async response=>{
            const data = await response.json();

            return data;
        },
        async e=>{
            if(e.cause && e.cause.code==='ECONNREFUSED') {
                console.error("Connection Refused. Teams probably isn't in debug mode.")

                const tryAgain = await inquirer.select({
                    message: "What would you like to do?",
                    choices: [
                        {name:"Try restarting teams in debug mode", value:true},
                        {name:"Give up", value:false}
                    ]
                })

                if(tryAgain) {
                    console.log("Lets try!\n");
                    const pathToTeams = existsSync("/Applications/Microsoft Teams.app") ? "/Applications/Microsoft Teams.app" : await inquirer.input({message:"What's the path to teams?"});

                    const waitToQuit = 5000;
                    const bar1 = new cliProgress.SingleBar({}, {...cliProgress.Presets.shades_classic, format:'{bar} Quitting Teams'});
                    const quitInterval = setInterval(()=>bar1.increment(200/(waitToQuit/100)), 100);
                    bar1.start(200,0);
                    exec(`osascript -e 'tell application "Microsoft Teams" to quit'`)
                    await delay(waitToQuit);
                    bar1.update(200);
                    bar1.stop();
                    clearInterval(quitInterval);
                    

                    const waitForLaunch = 10000;
                    const bar2 = new cliProgress.SingleBar({}, {...cliProgress.Presets.shades_classic, format:'{bar} Relaunching Teams with Remote Debugging Port Open'});
                    const launchInterval = setInterval(()=>bar2.increment(200/(waitForLaunch/100)), 100);
                    
                    bar2.start(200,0);
                    exec(`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9222 --remote-allow-origins=http://localhost:9222" open -a "${pathToTeams}"`);
                    await delay(waitForLaunch);
                    bar2.update(200);
                    bar2.stop();
                    clearInterval(launchInterval);
                    
                    console.log("Teams relaunched!")

                    return await getTargets();
                    
                }
                else process.exit(1)

            }
            else {
                throw e;
            }
        }
    )

}


async function chooseTarget(data) {
    const dataDictionary = data.reduce((a,c)=>{
        const output = {...a};
        output[c.id] = c;
        return output;
    }, {})

    const relevantSockets = data
                            .filter(v=>v.url.match("xplatplugins.aspx"))
                            .map(v=>{
                                return {
                                    name:dataDictionary[v.parentId].title,
                                    value:v.webSocketDebuggerUrl
                                };
                            })

    if(relevantSockets.length===0) {
        console.log("No Recap Pages, open a recap in teams and try again.");

        const checkagain = await inquirer.select({message:"Please go open a recap window and continue", choices:[
                        {name:"Check again", value:true},
                        {name:"Exit", value:false}]})
        console.log();

        if(checkagain){
            return await getTargets().then(chooseTarget);
        }
        else process.exit(1);
    }
    else {
        const target = relevantSockets.length===1 ? relevantSockets[0].value : await inquirer.select({
            message: 'inquirer.select your recap window',
            choices: relevantSockets

        })

        return target
    }
}

function connectToRecap(targetSocket) {
    return new Promise(resolve=>{

        const ws = new WebSocket(targetSocket);
        
        let requestID = 1;
        const sendWS = jsonMessage=>{
            ws.send(JSON.stringify({...JSON.parse(jsonMessage), id:requestID}))
            requestID++;
        }
        ws.on('error', console.error);

        ws.on('open', function open() {
            sendWS(`{ "method": "Browser.setDownloadBehavior", "params": { "behavior": "default", "eventsEnabled": true } }`)
            console.log("Downloading!");
            sendWS(`{"method": "Runtime.evaluate", "params": { "expression": "(()=>{let downloadButton = document.querySelector('div:has(> button#downloadTranscript)');\\nlet reactPropsName = Object.getOwnPropertyNames(downloadButton).filter(v=>v.match(/reactProps/))[0];\\nlet downloadVTT = downloadButton[reactPropsName].children[0].props.subMenuProps.items[1];\\n downloadVTT.onClick(); return 'clicked'})()"}}`);


            
        });

        ws.on('message', function message(data) {
            //console.log('received: %s', data);

            const parsedData = JSON.parse(data);
            if(parsedData.method === "Browser.downloadProgress" && parsedData.params.state==="completed") {
                ws.close();
                resolve(parsedData.params.filePath);
            }
        });
    })
    //ws.onmessage = (event) => console.log(event.data);
}

getTargets()
.then(data=>chooseTarget(data))
.then(target=>connectToRecap(target))
.then(path=>console.log(`File downloaded to ${path}`));