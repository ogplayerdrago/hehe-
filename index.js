const { Client, GatewayIntentBits, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle, PermissionsBitField } = require("discord.js");
const config = require("./config");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates
  ]
});

const users = new Map();
const vcMap = new Map();

function getUser(id){
  if(!users.has(id)){
    users.set(id,{
      balance:0,totalEarned:0,totalPaid:0,
      messages:0,voiceTime:0,
      lastMessageTime:0,spamCount:0,lastMessages:[]
    });
  }
  return users.get(id);
}

client.once("ready",()=>console.log("Bot Ready"));

// MESSAGE SYSTEM
client.on("messageCreate",(message)=>{
  if(message.author.bot) return;

  const user=getUser(message.author.id);
  const now=Date.now();
  const content=message.content.toLowerCase().trim();

  if(content.length<3) return;

  if(user.lastMessages.includes(content)){
    user.spamCount++;return;
  }

  if(now-user.lastMessageTime<5000){
    user.spamCount++;return;
  }

  if(user.lastMessages.length>=5) user.lastMessages.shift();
  user.lastMessages.push(content);

  if(user.spamCount>=5){
    return message.reply("🚫 Stop spamming.");
  }

  user.balance+=0.02;
  user.totalEarned+=0.02;
  user.messages++;
  user.lastMessageTime=now;

  if(message.content==="!wallet"){
    sendWallet(message,user);
  }
});

// VC
client.on("voiceStateUpdate",(oldState,newState)=>{
  const id=newState.id;

  if(!oldState.channel && newState.channel){
    vcMap.set(id,Date.now());
  }

  if(oldState.channel && !newState.channel){
    const join=vcMap.get(id);
    if(!join) return;

    const mins=(Date.now()-join)/60000;
    if(mins<2) return;

    const user=getUser(id);
    user.balance+=mins*0.01;
    user.totalEarned+=mins*0.01;
    user.voiceTime+=mins;

    vcMap.delete(id);
  }
});

// WALLET UI
function sendWallet(message,user){
  const embed=new EmbedBuilder()
  .setTitle("💼 STAFF WALLET")
  .addFields(
    {name:"Balance",value:`₹${user.balance.toFixed(2)}`,inline:true},
    {name:"Earned",value:`₹${user.totalEarned.toFixed(2)}`,inline:true},
    {name:"Paid",value:`₹${user.totalPaid.toFixed(2)}`,inline:true}
  );

  const btn=new ButtonBuilder()
  .setCustomId("claim")
  .setLabel("Claim Salary")
  .setStyle(ButtonStyle.Success);

  const row=new ActionRowBuilder().addComponents(btn);

  message.reply({embeds:[embed],components:[row]});
}

// CLAIM
client.on("interactionCreate",async(i)=>{
  if(!i.isButton()) return;

  if(i.customId==="claim"){
    const ch=await i.guild.channels.create({
      name:`claim-${i.user.username}`,
      type:0,
      permissionOverwrites:[
        {id:i.guild.id,deny:[PermissionsBitField.Flags.ViewChannel]},
        {id:i.user.id,allow:[PermissionsBitField.Flags.ViewChannel]},
        {id:config.staffRole,allow:[PermissionsBitField.Flags.ViewChannel]}
      ]
    });

    ch.send(`💸 <@${i.user.id}> claim request`);
    i.reply({content:"Ticket created",ephemeral:true});
  }
});

// PAY
client.on("messageCreate",(message)=>{
  if(!message.member.roles.cache.has(config.staffRole)) return;

  const args=message.content.split(" ");
  if(args[0]==="!pay"){
    const u=message.mentions.users.first();
    const amt=parseFloat(args[2]);

    const user=getUser(u.id);
    user.balance-=amt;
    user.totalPaid+=amt;

    message.reply(`Paid ₹${amt}`);
  }
});

// RESET SPAM
setInterval(()=>{
  users.forEach(u=>u.spamCount=0);
},10*60*1000);

client.login(config.token);
